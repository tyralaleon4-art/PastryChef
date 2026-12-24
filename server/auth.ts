import { accessExpired } from "@shared/subscription";
import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { storage } from "./storage";
import type { User } from "@shared/schema";

declare module "express-session" {
  interface SessionData {
    userId: string;
    userRole: string;
    demoLanguage?: "pl" | "en";
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  if (req.session.userRole !== "admin") {
    return res.status(403).json({ message: "Forbidden: Admin access required" });
  }
  next();
}

export async function getCurrentUser(req: Request): Promise<User | undefined> {
  if (!req.session?.userId) return undefined;
  return storage.getUser(req.session.userId);
}

// Check current database state even when a session predates an access change.
export async function requireSubscription(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) return res.status(401).json({ message: "Unauthorized" });
  try {
    const account = await storage.getUser(req.session.userId);
    if (!account) return res.status(401).json({ message: "Unauthorized" });
    req.session.userRole = account.role;
    if (accessExpired(account)) return res.status(402).json({ code: "SUBSCRIPTION_EXPIRED" });
    next();
  } catch (error) { next(error); }
}
