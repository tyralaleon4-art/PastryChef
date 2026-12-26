import type { RequestHandler } from "express";
import { chatStorage } from "./replit_integrations/chat/storage";
import { aiError, runAI, AiError } from "./ai-usage";
import { compatible, openai } from "./ai-provider";
import { storage } from "./storage";
import { messages } from "@shared/schema";
import { z } from "zod";
const history = z.array(
  z.object({ role: z.enum(["user", "assistant"]), content: z.string() }),
);
export function chatHandler(recipe: boolean): RequestHandler {
  return async (req, res) => {
    const id = req.session.userId!;
    const conversationId = recipe ? req.body.conversationId : req.params.id;
    const message = recipe ? req.body.message : req.body.content;
    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 12000
    )
      return res.sendStatus(400);
    const ctrl = new AbortController();
    res.once("close", () => ctrl.abort());
    try {
      if (
        conversationId !== undefined &&
        (typeof conversationId !== "string" ||
          !conversationId ||
          !(await chatStorage.getConversation(conversationId, id)))
      )
        return res.sendStatus(404);
      const past = history.safeParse(
        conversationId
          ? await chatStorage.getMessagesByConversation(conversationId)
          : (req.body.conversationHistory ?? []),
      );
      if (!past.success) return res.sendStatus(400);
      const key = JSON.stringify([
        conversationId,
        req.get("Idempotency-Key") ?? "",
        message,
        conversationId ? null : past.data,
      ]);
      const fullResponse = await runAI(
        id,
        "chat",
        key,
        async (track) => {
          const context = recipe ? await recipeContext(id) : "";
          const stream = await compatible(
            recipe ? "gpt-4o-mini" : "gpt-5.1",
            async (model) =>
              openai.chat.completions.create(
                {
                  model,
                  store: false,
                  stream: true,
                  stream_options: { include_usage: true },
                  max_completion_tokens: 2048,
                  messages: [
                    {
                      role: "system",
                      content: context || "You are a helpful assistant.",
                    },
                    ...past.data.slice(-20).map((m) => ({
                      ...m,
                      content: m.content.slice(0, 6000),
                    })),
                    { role: "user", content: message },
                  ],
                },
                { signal: ctrl.signal },
              ),
          );
          res.set({
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-store",
          });
          let text = "",
            finished = false;
          for await (const chunk of stream) {
            if (chunk.usage) track(chunk);
            const content = chunk.choices[0]?.delta.content;
            if (content) {
              text += content;
              res.write(`data: ${JSON.stringify({ content })}\n\n`);
            }
            if (
              ["stop", "length"].includes(chunk.choices[0]?.finish_reason ?? "")
            )
              finished = true;
          }
          if (!text.trim() || !finished || ctrl.signal.aborted)
            throw new Error("Incomplete stream");
          return text;
        },
        conversationId
          ? async (tx, text) => {
              const now = Date.now();
              await tx.insert(messages).values([
                {
                  conversationId,
                  role: "user",
                  content: message,
                  createdAt: new Date(now),
                },
                {
                  conversationId,
                  role: "assistant",
                  content: text,
                  createdAt: new Date(now + 1),
                },
              ]);
            }
          : undefined,
        req.get("Idempotency-Key"),
      );
      res.end(`data: ${JSON.stringify({ done: true, fullResponse })}\n\n`);
    } catch (e) {
      if (res.destroyed || aiError(res, e)) return;
      if (res.headersSent) res.end('data: {"error":"AI_ERROR"}\n\n');
      else res.sendStatus(502);
    }
  };
}
async function recipeContext(userId: string) {
  const recipes = await storage.getRecipes(userId);
  const ingredients = await storage.getIngredients(userId);

  // Build compact context from recipes (minimize tokens)
  const recipeContext = recipes
    .map((r) => {
      const ings = r.recipeIngredients
        .map((ri) => `${ri.ingredient.name} ${ri.quantity}${ri.unit}`)
        .join(", ");
      const parts = (r.recipeSubrecipes ?? [])
        .map((sub) => `${sub.childRecipe.name} ${sub.quantity} ${sub.unit}`)
        .join(", ");
      const composition = [ings, parts && `Półprodukty: ${parts}`]
        .filter(Boolean)
        .join("; ");
      return `${r.name} (${r.category?.name || "Bez kategorii"}): ${composition}`;
    })
    .join("\n");

  const ingredientNames = ingredients.map((i) => i.name).join(", ");

  // Build system message with compact recipe knowledge
  return `Jesteś ekspertem cukierniczym i piekarzem. Masz dostęp do bazy przepisów i składników użytkownika.

PRZEPISY (${recipes.length}):
${recipeContext.slice(0, 50000)}

DOSTĘPNE SKŁADNIKI: ${ingredientNames.slice(0, 10000)}

Używaj tej wiedzy do sugerowania przepisów, zamienników, kosztów i technik cukierniczych.
Odpowiadaj po polsku, konkretnie. Przy nowych przepisach podaj dokładne ilości.`;
}
