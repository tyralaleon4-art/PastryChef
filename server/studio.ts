import express, { type Express } from "express";
import sharp from "sharp";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { studios } from "@shared/schema";
import { studioSchema, noStudio } from "@shared/studio";
import { requireAuth } from "./auth";
import { createRateLimiter } from "./rate-limit";
export async function studioFor(id: string) {
  const [row] = await db.select().from(studios).where(eq(studios.userId, id));
  return row ? studioSchema.parse(row.settings) : noStudio;
}
export async function cleanLogo(bytes: Buffer, mime: string) {
  if (
    !Buffer.isBuffer(bytes) ||
    !bytes.length ||
    bytes.length > 3 * 1024 * 1024
  )
    throw Error("Invalid file size");
  const format = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    ? "jpeg"
    : bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
      ? "png"
      : bytes.subarray(0, 4).toString() === "RIFF" &&
          bytes.subarray(8, 12).toString() === "WEBP"
        ? "webp"
        : null;
  if (!format || mime !== `image/${format}`) throw Error("Invalid type");
  const image = sharp(bytes, { limitInputPixels: 16000000, failOn: "warning" });
  const meta = await image.metadata();
  if (meta.format !== format || (meta.pages ?? 1) > 1)
    throw Error("Invalid image");
  const buffer = await image
    .rotate()
    .resize(360, 180, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 86 })
    .toBuffer();
  if (buffer.length > 59000) throw Error("Image too complex");
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}
export function registerStudio(app: Express) {
  const limit = createRateLimiter({
    windowMs: 60000,
    max: 20,
    keyGenerator: (req) => req.session.userId!,
    message: "Try later",
  });
  app.use("/api/studio", requireAuth, (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const owner = req.get("X-Studio-Owner");
    if (owner && owner !== req.session.userId) return res.sendStatus(409);
    if (req.session.userRole === "demo") return res.sendStatus(403);
    next();
  });
  app.get("/api/studio", async (req, res, next) => {
    try {
      res.json(await studioFor(req.session.userId!));
    } catch (e) {
      next(e);
    }
  });
  app.post(
    "/api/studio/preview",
    limit,
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: "3mb",
    }),
    async (req, res) => {
      try {
        res.json({
          logo: await cleanLogo(req.body, req.get("content-type") ?? ""),
        });
      } catch {
        res.sendStatus(422);
      }
    },
  );
  app.put("/api/studio", limit, async (req, res, next) => {
    const input = studioSchema.safeParse(req.body);
    if (!input.success) return res.sendStatus(400);
    const userId = req.session.userId!,
      settings = input.data;
    try {
      if (settings.logo && settings.logo !== (await studioFor(userId)).logo) {
        try {
          settings.logo = await cleanLogo(
            Buffer.from(settings.logo.split(",")[1], "base64"),
            "image/jpeg",
          );
        } catch {
          return res.sendStatus(422);
        }
      }
      await db
        .insert(studios)
        .values({ userId, settings })
        .onConflictDoUpdate({ target: studios.userId, set: { settings } });
      res.json(settings);
    } catch (e) {
      next(e);
    }
  });
}
