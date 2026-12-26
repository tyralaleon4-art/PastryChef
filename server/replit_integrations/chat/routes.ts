import type { Express, Request, Response } from "express";

import { chatStorage } from "./storage";
import { requireAuth } from "../../auth";
import { aiRateLimiter } from "../../rate-limit";

import {chatHandler} from '../../ai-chat';
export function registerChatRoutes(app: Express): void {
  // Get all conversations for the authenticated user
  app.get("/api/conversations", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const conversations = await chatStorage.getAllConversations(userId);
      res.json(conversations);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  // Get single conversation with messages (scoped to owner)
  app.get("/api/conversations/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const userId = req.session.userId!;
      const conversation = await chatStorage.getConversation(id, userId);
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const msgs = await chatStorage.getMessagesByConversation(id);
      res.json({ ...conversation, messages: msgs });
    } catch (error) {
      console.error("Error fetching conversation:", error);
      res.status(500).json({ error: "Failed to fetch conversation" });
    }
  });

  // Create new conversation for the authenticated user
  app.post("/api/conversations", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const { title } = req.body;
      const conversation = await chatStorage.createConversation(title || "New Chat", userId);
      res.status(201).json(conversation);
    } catch (error) {
      console.error("Error creating conversation:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });

  // Delete conversation (scoped to owner)
  app.delete("/api/conversations/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const userId = req.session.userId!;
      const deleted = await chatStorage.deleteConversation(id, userId);
      if (!deleted) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });

  app.post('/api/conversations/:id/messages',requireAuth,aiRateLimiter,chatHandler(false));
}
