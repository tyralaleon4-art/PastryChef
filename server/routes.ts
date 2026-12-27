import {registerStarter} from "./starter-routes";
import {registerCheckout} from "./checkout";
import {registerPasswordReset} from "./password-reset";
import { legalReady, termsVersion } from "@shared/legal";
import { registerEmailVerification, sendVerification } from "./email-verification";
import {sendMail,welcomeMail,passwordChangedMail} from "./mail";
import {registerFirstSteps} from "./first-steps";
import {registerStudio,studioFor} from "./studio";
import {registerOwner,changeAccess} from "./owner";
import {db} from "./db";
import {users,starterCopies} from "@shared/schema";
import {eq,and,like} from "drizzle-orm";
import { registerSubscriptionContact } from "./subscription-contact";
import { registerRecipeProtection } from "./recipe-protection";
import { registerDemo } from "./demo";
import { subscriptionStatuses } from "@shared/subscription";
import { registerRecipeSharing } from "./recipe-sharing";
import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { registerChatRoutes } from "./replit_integrations/chat";
import { registerAIRoutes } from "./ai-routes";
import { requireSubscription, requireAuth, requireAdmin, hashPassword, verifyPassword } from "./auth";
import { createRateLimiter, loginRateLimiter } from "./rate-limit";
import { renderProductionPlanPrint } from "./production-plan-print";
import { 
  insertCategorySchema, 
  insertIngredientCategorySchema,
  insertIngredientSchema, 
  insertRecipeSchema,
  insertRecipeIngredientSchema,
  insertRecipeSubrecipeSchema,
  insertInventoryLogSchema,
  insertProductionPlanSchema,
  insertProductionPlanRecipeSchema,
  insertUserSchema
} from "@shared/schema";
import { z } from "zod";
import { registerIngredientMergeRoutes } from "./ingredient-merge";

function isOwnershipError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("does not belong to user");
}

function isCycleError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("Recipe cycle detected");
}

function logAuthError(operation: string, error: unknown): void {
  const detail = error instanceof Error ? error.stack || error.message : String(error);
  console.error(`[auth] ${operation} failed: ${detail}`);
}

const accessFields = z.object({
  accessKind:z.enum(["standard","paid","vip"]).optional(),
  email: z.string().trim().email().max(254).or(z.literal("").transform(() => null)).nullable().optional(),
  subscriptionStatus: z.enum(subscriptionStatuses).optional(),
  subscriptionExpiresAt: z.string().datetime({ offset: true }).transform(value => new Date(value)).nullable().optional(),
});

export async function registerRoutes(app: Express): Promise<Server> {
  app.use("/api/auth", (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  registerDemo(app);
  registerPasswordReset(app);
  registerEmailVerification(app);
  registerSubscriptionContact(app);
  registerCheckout(app);
  app.use("/api", (req, res, next) => {
    if (/^\/(auth|public)(\/|$)/i.test(req.path)) return next();
    return requireSubscription(req, res, next);
  });
  registerOwner(app);
  registerStarter(app);
  registerStudio(app);
  registerFirstSteps(app);
  registerIngredientMergeRoutes(app);
  registerRecipeSharing(app);
  registerRecipeProtection(app);

  // ==================== AUTH ROUTES ====================
  const registrationLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000, max: 10,
    keyGenerator: req => req.ip || req.socket.remoteAddress || "unknown",
    message: "Too many registration attempts",
  });
  const registration = z.object({
    username: z.string().trim().toLowerCase().min(3).max(64).regex(/^\S+$/),
    email: z.string().trim().toLowerCase().max(254).email(),
    displayName: z.string().trim().max(120).nullish().transform(value => value || null),
    password: z.string().min(6).refine(value => Buffer.byteLength(value) <= 72 && !!value.trim()),
    acceptedTerms: z.string().optional(),
  });
  app.post("/api/auth/register", registrationLimit, async (req, res) => {
    if (req.session.userId) return res.status(403).json({ message: "Already signed in" });
    const input = registration.safeParse(req.body);
    if (!input.success) return res.status(400).json({ code: "INVALID_REGISTRATION" });
    try {
      const { username, email, displayName, password, acceptedTerms } = input.data;
      // The exact current version, so a stale page cannot accept wording it never showed.
      if (legalReady() && acceptedTerms !== termsVersion) return res.status(400).json({ code: "TERMS_REQUIRED" });
      const result = username === "demo_pastry_pro" ? "USERNAME_TAKEN"
        : await storage.registerTrial(username, email, await hashPassword(password), displayName, legalReady() ? termsVersion : null);
      if (typeof result === "string") return res.status(409).json({
        code: result, message: result === "USERNAME_TAKEN" ? "Username already taken" : "Email already in use",
      });
      const user = result;
      const sessionError = () => res.status(500).json({ code: "ACCOUNT_CREATED_LOGIN_REQUIRED" });
      req.session.regenerate(error => {
        if (error) return sessionError();
        req.session.userId = user.id;
        req.session.userRole = user.role;
        req.session.save(saveError => {
          if (saveError) return sessionError();
          const { password: _, billingCustomerId: _billing, ...safeUser } = user;
          res.status(201).json(safeUser);
          const pl = !req.get("accept-language")?.toLowerCase().startsWith("en");
          void sendVerification(user, pl);
        });
      });
    } catch {
      res.status(500).json({ message: "Registration failed" });
    }
  });

  app.post("/api/auth/login", loginRateLimiter, async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }
      const user = await storage.getUserByUsername(username);
      if (!user || user.role === "demo") {
        return res.status(401).json({ message: "Invalid username or password" });
      }
      const valid = await verifyPassword(password, user.password);
      if (!valid) {
        return res.status(401).json({ message: "Invalid username or password" });
      }
      req.session.userId = user.id;
      req.session.userRole = user.role;
      // Wait for session to be persisted to DB before responding
      req.session.save(async (err) => {
        if (err) {
          logAuthError("login session save", err);
          return res.status(500).json({ message: "Failed to save session" });
        }
        try {await db.update(users).set({lastLoginAt:new Date()}).where(eq(users.id,user.id));}
        catch {console.warn('Login timestamp unavailable');}
        const { password: _, billingCustomerId: _billing, ...safeUser } = user;
        res.json(safeUser);
      });
    } catch (error) {
      logAuthError("login", error);
      res.status(500).json({ message: "Failed to login" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(error => {
      if (error) return res.status(500).json({message:"Logout failed"});
      res.clearCookie("connect.sid", { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
      res.json({ message: "Logged out" });
    });
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    try {
      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ message: "User not found" });
      }
      const { password: _, billingCustomerId: _billing, ...safeUser } = user;
      res.json(user.role === "demo" ? { ...safeUser, isDemo: true, language: req.session.demoLanguage ?? "pl" } : safeUser);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Update own profile (displayName, language, password)
  app.put("/api/auth/profile", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { displayName, language, currentPassword, newPassword, email } = req.body;

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      const updates: any = {};

      if (displayName !== undefined) {
        updates.displayName = displayName || null;
      }
      if (language !== undefined) {
        if (language !== "pl" && language !== "en") {
          return res.status(400).json({ message: "Language must be 'pl' or 'en'" });
        }
        updates.language = language;
      }

      if (email !== undefined) {
        const parsed = z.string().trim().toLowerCase().email().max(254).safeParse(email);
        if (!parsed.success) return res.status(400).json({ code: "INVALID_EMAIL" });
        const { verifyPassword } = await import("./auth");
        if (user.role === "demo" || typeof currentPassword !== "string" || !(await verifyPassword(currentPassword, user.password))) {
          return res.status(400).json({ code: "WRONG_PASSWORD" });
        }
        const others = await storage.getAllUsers();
        if (others.some(other => other.id !== userId && other.email?.trim().toLowerCase() === parsed.data)) {
          return res.status(409).json({ code: "EMAIL_TAKEN" });
        }
        updates.email = parsed.data;
      }

      if (newPassword) {
        if (!currentPassword) {
          return res.status(400).json({ message: "Podaj aktualne hasło" });
        }
        const { verifyPassword, hashPassword } = await import("./auth");
        const valid = await verifyPassword(currentPassword, user.password);
        if (!valid) {
          return res.status(400).json({ message: "Aktualne hasło jest nieprawidłowe" });
        }
        if (newPassword.length < 6) {
          return res.status(400).json({ message: "Nowe hasło musi mieć min. 6 znaków" });
        }
        updates.password = await hashPassword(newPassword);
      }

      const updated = await storage.updateUser(userId, updates);
      if (!updated) return res.status(404).json({ message: "User not found" });
      const { password: _, billingCustomerId: _billing, ...safeUser } = updated;
      res.json(safeUser);
      if (updates.email && updated) void sendVerification(updated, updated.language !== "en");
      if (newPassword && updated.email) {
        const pl = updated.language !== "en";
        void sendMail(updated.email, passwordChangedMail(pl), pl);
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  // ==================== ADMIN ROUTES ====================
  app.get("/api/admin/users", requireAuth, requireAdmin, async (req, res) => {
    try {
      const allUsers = await storage.getAllUsers();
      const safe = allUsers.filter(u => u.role !== "demo").map(({ password: _, billingCustomerId: _billing, ...u }) => u);
      res.json(safe);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  app.post("/api/admin/users", requireAuth, requireAdmin, async (req, res) => {
    try {
      const access = accessFields.safeParse(req.body);
      if (!access.success) return res.status(400).json({ message: "Invalid email, subscription status or expiry date" });
      const { username, password, role, displayName, language } = req.body;
      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }
      if (language !== undefined && language !== "pl" && language !== "en") {
        return res.status(400).json({ message: "Language must be 'pl' or 'en'" });
      }
      if (role && !["admin", "user"].includes(role)) return res.status(400).json({ message: "Invalid role" });
      if (String(username).trim().toLowerCase() === "demo_pastry_pro") return res.status(409).json({ message: "Username reserved" });
      const existing = await storage.getUserByUsername(username);
      if (existing) {
        return res.status(409).json({ message: "Username already taken" });
      }
      const hashed = await hashPassword(password);
      if (role==="admin"|| (access.data.subscriptionStatus && access.data.subscriptionStatus!=="active"))access.data.accessKind="standard";
      const user = await storage.createUser({ ...access.data, username, password: hashed, role: role || "user", displayName: displayName || null, language: language || "pl" },req.session.userId!);
      const { password: _, billingCustomerId: _billing, ...safeUser } = user;
      res.status(201).json(safeUser);
    } catch (error) {
      res.status(500).json({ message: "Failed to create user" });
    }
  });

  app.put("/api/admin/users/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const access = accessFields.safeParse(req.body);
      if (!access.success) return res.status(400).json({ message: "Invalid email, subscription status or expiry date" });
      const { username, password, role, displayName, language } = req.body;
      if ((await storage.getUser(id))?.role === "demo") return res.sendStatus(403);
      const updateData: any = { ...access.data };
      if (role && !["admin", "user"].includes(role)) return res.status(400).json({ message: "Invalid role" });
      if (String(username).trim().toLowerCase() === "demo_pastry_pro") return res.status(409).json({ message: "Username reserved" });
      if (username) updateData.username = username;
      if (role) updateData.role = role;
      if (displayName !== undefined) updateData.displayName = displayName;
      if (language !== undefined) {
        if (language !== "pl" && language !== "en") return res.status(400).json({ message: "Language must be 'pl' or 'en'" });
        updateData.language = language;
      }
      if (password) updateData.password = await hashPassword(password);
      if(req.session.userId===id&&role&&role!=="admin")return res.sendStatus(400);
      const updated = await changeAccess(req.session.userId!,id,updateData);
      if (!updated) return res.status(404).json({ message: "User not found" });
      const { password: _, billingCustomerId: _billing, ...safeUser } = updated;
      res.json(safeUser);
    } catch (error) {
      res.status(500).json({ message: "Failed to update user" });
    }
  });

  app.delete("/api/admin/users/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      if ((await storage.getUser(id))?.role === "demo") return res.sendStatus(403);
      // Prevent deleting yourself
      if (id === req.session.userId) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }
      const deleted = await changeAccess(req.session.userId!,id,null);
      if (!deleted) return res.status(404).json({ message: "User not found" });
      res.status(204).send();
    } catch (error) {
      if(error instanceof Error && error.message==="OPEN_BILLING")return res.status(409).json({message:"Zakończ subskrypcję testową przed usunięciem konta. / End the sandbox subscription before deleting this account."});
      res.status(500).json({ message: "Failed to delete user" });
    }
  });

  // Admin: copy all recipes from one account to another account.
  app.post("/api/admin/users/:id/import-recipes", requireAuth, requireAdmin, async (req, res) => {
    try {
      const { id: sourceUserId } = req.params;
      const body = z.object({ targetUserId: z.string().min(1) }).parse(req.body);
      if (sourceUserId === body.targetUserId) {
        return res.status(400).json({ message: "Source and target accounts must be different" });
      }
      const sourceUser = await storage.getUser(sourceUserId);
      const targetUser = await storage.getUser(body.targetUserId);
      if (targetUser?.role === "demo") return res.sendStatus(403);
      if (!sourceUser || !targetUser) return res.status(404).json({ message: "User not found" });
      res.json(await storage.transferRecipes(sourceUserId, body.targetUserId));
    } catch (error) {
      if (isCycleError(error)) return res.status(400).json({ message: "Recipe cycle detected" });
      if (error instanceof Error && error.message === "Missing subrecipe in import") {
        return res.status(409).json({ message: error.message });
      }
      console.error("Error importing recipes:", error);
      if (error instanceof z.ZodError) return res.status(400).json({ message: "targetUserId is required" });
      res.status(500).json({ message: "Failed to import recipes" });
    }
  });

  // Admin: impersonate / view user data
  app.get("/api/admin/users/:id/data", requireAuth, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const user = await storage.getUser(id);
      if (!user) return res.status(404).json({ message: "User not found" });
      const recipes = await storage.getRecipes(id);
      const ingredientsList = await storage.getIngredients(id);
      const categoriesList = await storage.getCategories(id);
      res.json({ user: { ...user, password: undefined, billingCustomerId: undefined }, recipes, ingredients: ingredientsList, categories: categoriesList });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user data" });
    }
  });

  // ==================== CATEGORIES ====================
  app.get("/api/categories", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const cats = await storage.getCategories(userId);
      res.json(cats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch categories" });
    }
  });

  app.post("/api/categories", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const category = insertCategorySchema.parse(req.body);
      const newCategory = await storage.createCategory(category, userId);
      res.status(201).json(newCategory);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid category data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create category" });
      }
    }
  });

  app.put("/api/categories/:id", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { id } = req.params;
      const category = insertCategorySchema.partial().parse(req.body);
      const updated = await storage.updateCategory(id, category, userId);
      if (!updated) return res.status(404).json({ message: "Category not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid category data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to update category" });
      }
    }
  });

  app.delete("/api/categories/:id", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { id } = req.params;
      const deleted = await storage.deleteCategory(id, userId);
      if (!deleted) return res.status(404).json({ message: "Category not found" });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete category" });
    }
  });

  // ==================== INGREDIENT CATEGORIES ====================
  app.get("/api/ingredient-categories", requireAuth, async (req, res) => {
    try {
      const cats = await storage.getIngredientCategories(req.session.userId!);
      res.json(cats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch ingredient categories" });
    }
  });

  app.post("/api/ingredient-categories", requireAuth, async (req, res) => {
    try {
      const category = insertIngredientCategorySchema.parse(req.body);
      const newCategory = await storage.createIngredientCategory(category, req.session.userId!);
      res.status(201).json(newCategory);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid ingredient category data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create ingredient category" });
      }
    }
  });

  app.put("/api/ingredient-categories/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const category = insertIngredientCategorySchema.partial().parse(req.body);
      const updated = await storage.updateIngredientCategory(id, category, req.session.userId!);
      if (!updated) return res.status(404).json({ message: "Ingredient category not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid ingredient category data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to update ingredient category" });
      }
    }
  });

  app.delete("/api/ingredient-categories/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.session.userId!;
      const usageCount = await storage.getIngredientCategoryUsage(id, userId);
      if (usageCount === undefined) return res.status(404).json({ message: "Ingredient category not found" });
      const replacementCategoryId = req.body?.replacementCategoryId;
      if (replacementCategoryId !== undefined && replacementCategoryId !== null && typeof replacementCategoryId !== "string") {
        return res.status(400).json({ message: "replacementCategoryId must be a category ID or null" });
      }
      if (replacementCategoryId) {
        const categories = await storage.getIngredientCategories(userId);
        if (replacementCategoryId === id || !categories.some(category => category.id === replacementCategoryId)) {
          return res.status(400).json({ message: "Replacement ingredient category not found" });
        }
      }
      const deleted = await storage.deleteIngredientCategory(id, userId, replacementCategoryId ?? null);
      if (!deleted) return res.status(404).json({ message: "Ingredient category not found" });
      res.json({ deleted: true, usageCount, reassignedTo: replacementCategoryId ?? null });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete ingredient category" });
    }
  });

  // ==================== INGREDIENTS ====================
  app.get("/api/ingredients", requireAuth, async (req, res) => {
    try {
      const { search } = req.query;
      const ingredientsList = await storage.getIngredients(req.session.userId!, search as string | undefined);
      res.json(ingredientsList);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch ingredients" });
    }
  });

  // Register before /:id so "similar" is not interpreted as an ingredient ID.
  app.get("/api/ingredients/similar", requireAuth, async (req, res) => {
    try {
      const input = z.object({
        name: z.string().trim().min(2).max(200),
        unit: z.string().trim().min(1).max(40),
        supplier: z.string().trim().max(200).optional(),
        excludeId: z.string().uuid().optional(),
      }).parse(req.query);
      res.json(await storage.getSimilarIngredients(req.session.userId!, input));
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid similarity query", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to find similar ingredients" });
    }
  });

  app.get("/api/ingredients/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const ingredient = await storage.getIngredient(id, req.session.userId!);
      if (!ingredient) return res.status(404).json({ message: "Ingredient not found" });
      res.json(ingredient);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch ingredient" });
    }
  });

  app.post("/api/ingredients", requireAuth, async (req, res) => {
    try {
      const ingredient = insertIngredientSchema.parse(req.body);
      if (ingredient.categoryId) {
        const categories = await storage.getIngredientCategories(req.session.userId!);
        if (!categories.some(category => category.id === ingredient.categoryId)) {
          return res.status(400).json({ message: "Ingredient category not found" });
        }
      }
      const newIngredient = await storage.createIngredient(ingredient, req.session.userId!);
      res.status(201).json(newIngredient);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid ingredient data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create ingredient" });
      }
    }
  });

  app.put("/api/ingredients/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const ingredient = insertIngredientSchema.partial().parse(req.body);
      if (ingredient.categoryId) {
        const categories = await storage.getIngredientCategories(req.session.userId!);
        if (!categories.some(category => category.id === ingredient.categoryId)) {
          return res.status(400).json({ message: "Ingredient category not found" });
        }
      }
      const updated = await storage.updateIngredient(id, ingredient, req.session.userId!);
      if (!updated) return res.status(404).json({ message: "Ingredient not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid ingredient data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to update ingredient" });
      }
    }
  });

  app.delete("/api/ingredients/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteIngredient(id, req.session.userId!);
      if (!deleted) return res.status(404).json({ message: "Ingredient not found" });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete ingredient" });
    }
  });

  // ==================== RECIPES ====================
  app.get("/api/recipes", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { search, categoryId } = req.query;
      const recipeList = await storage.getRecipes(userId, search as string, categoryId as string);
      const gifts=await db.select({id:starterCopies.localId}).from(starterCopies).where(and(eq(starterCopies.userId,userId),like(starterCopies.source,'r:%')));
      const ids=new Set(gifts.map(g=>g.id));
      res.json(recipeList.map(r=>ids.has(r.id)?{...r,starterGift:true}:r));
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch recipes" });
    }
  });

  app.get("/api/recipes/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const recipe = await storage.getRecipe(id, req.session.userId!);
      if (!recipe) return res.status(404).json({ message: "Recipe not found" });
      res.json(recipe);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch recipe" });
    }
  });

  app.post("/api/recipes", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { recipeIngredients, recipeSubrecipes, ...recipeData } = req.body;
      const recipe = insertRecipeSchema.omit({isActive:true}).parse(recipeData);
      const validatedIngredients = recipeIngredients === undefined
        ? []
        : z.array(z.record(z.unknown())).parse(recipeIngredients).map(ri =>
          insertRecipeIngredientSchema.parse({ ...ri, recipeId: "pending" })
        );
      const validatedSubrecipes = recipeSubrecipes === undefined
        ? []
        : z.array(z.record(z.unknown())).parse(recipeSubrecipes).map(sr => {
            const parsed = insertRecipeSubrecipeSchema.parse({
              ...sr,
              parentRecipeId: "pending",
              quantity: String(sr.quantity ?? ""),
              unit: typeof sr.unit === "string" && sr.unit ? sr.unit : "g",
            });
            return { childRecipeId: parsed.childRecipeId, quantity: parsed.quantity, unit: parsed.unit };
          });

      const recipeWithIngredients = await storage.createRecipeWithIngredients(recipe, validatedIngredients, userId, validatedSubrecipes);
      res.status(201).json(recipeWithIngredients);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid recipe data", errors: error.errors });
      } else if (isCycleError(error)) {
        res.status(400).json({ message: "Cykl półproduktów jest niedozwolony — przepis nie może zawierać samego siebie ani tworzyć pętli / Subrecipe cycle is not allowed" });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Related resource not found" });
      } else {
        res.status(500).json({ message: "Failed to create recipe" });
      }
    }
  });

  app.put("/api/recipes/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const { recipeIngredients, recipeSubrecipes, ...recipeData } = req.body;
      const recipe = insertRecipeSchema.omit({isActive:true}).partial().parse(recipeData);
      const validatedIngredients = recipeIngredients === undefined ? undefined :
        z.array(z.record(z.unknown())).parse(recipeIngredients).map(ri =>
          insertRecipeIngredientSchema.parse({ ...ri, recipeId: id })
        );
      const validatedSubrecipes = recipeSubrecipes === undefined ? undefined :
        z.array(z.record(z.unknown())).parse(recipeSubrecipes).map(sr => {
          const parsed = insertRecipeSubrecipeSchema.parse({
            ...sr,
            parentRecipeId: id,
            quantity: String(sr.quantity ?? ""),
            unit: typeof sr.unit === "string" && sr.unit ? sr.unit : "g",
          });
          return { childRecipeId: parsed.childRecipeId, quantity: parsed.quantity, unit: parsed.unit };
        });
      const recipeWithIngredients = await storage.updateRecipeWithIngredients(id, recipe, validatedIngredients, req.session.userId!, validatedSubrecipes);
      if (!recipeWithIngredients) return res.status(404).json({ message: "Recipe not found" });
      res.json(recipeWithIngredients);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid recipe data", errors: error.errors });
      } else if (isCycleError(error)) {
        res.status(400).json({ message: "Cykl półproduktów jest niedozwolony — przepis nie może zawierać samego siebie ani tworzyć pętli / Subrecipe cycle is not allowed" });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Related resource not found" });
      } else {
        res.status(500).json({ message: "Failed to update recipe" });
      }
    }
  });

  app.post("/api/recipes/:id/duplicate", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const duplicated = await storage.duplicateRecipe(id, req.session.userId!);
      if (!duplicated) return res.status(404).json({ message: "Recipe not found" });
      res.status(201).json(duplicated);
    } catch (error) {
      res.status(500).json({ message: "Failed to duplicate recipe" });
    }
  });

  // Recipe Subrecipes CRUD
  app.get("/api/recipes/:recipeId/subrecipes", requireAuth, async (req, res) => {
    try {
      const subrecipes = await storage.getRecipeSubrecipes(req.params.recipeId, req.session.userId!);
      res.json(subrecipes);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch recipe subrecipes" });
    }
  });

  app.post("/api/recipes/:recipeId/subrecipes", requireAuth, async (req, res) => {
    try {
      const parsed = insertRecipeSubrecipeSchema.parse({
        ...req.body,
        parentRecipeId: req.params.recipeId,
        quantity: String(req.body.quantity ?? ""),
        unit: typeof req.body.unit === "string" && req.body.unit ? req.body.unit : "g",
      });
      const created = await storage.addRecipeSubrecipe(parsed, req.session.userId!);
      res.status(201).json(created);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid subrecipe data", errors: error.errors });
      } else if (isCycleError(error)) {
        res.status(400).json({ message: "Cykl półproduktów jest niedozwolony — przepis nie może zawierać samego siebie ani tworzyć pętli / Subrecipe cycle is not allowed" });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Recipe not found" });
      } else {
        res.status(500).json({ message: "Failed to add subrecipe" });
      }
    }
  });

  app.put("/api/recipe-subrecipes/:id", requireAuth, async (req, res) => {
    try {
      const parsed = insertRecipeSubrecipeSchema.partial().parse({
        ...req.body,
        ...(req.body.quantity !== undefined ? { quantity: String(req.body.quantity) } : {}),
      });
      const updated = await storage.updateRecipeSubrecipe(req.params.id, parsed, req.session.userId!);
      if (!updated) return res.status(404).json({ message: "Subrecipe not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid subrecipe data", errors: error.errors });
      } else if (isCycleError(error)) {
        res.status(400).json({ message: "Cykl półproduktów jest niedozwolony — przepis nie może zawierać samego siebie ani tworzyć pętli / Subrecipe cycle is not allowed" });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Recipe not found" });
      } else {
        res.status(500).json({ message: "Failed to update subrecipe" });
      }
    }
  });

  app.delete("/api/recipe-subrecipes/:id", requireAuth, async (req, res) => {
    try {
      const deleted = await storage.deleteRecipeSubrecipe(req.params.id, req.session.userId!);
      if (!deleted) return res.status(404).json({ message: "Subrecipe not found" });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete subrecipe" });
    }
  });

  app.delete("/api/recipes/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteRecipe(id, req.session.userId!);
      if (!deleted) return res.status(404).json({ message: "Recipe not found" });
      res.status(204).send();
    } catch (error) {
      if (error instanceof Error && ["PLAN_IN_USE", "SUBRECIPE_IN_USE"].includes(error.message)) return res.status(409).json({ code: error.message });
      res.status(500).json({ message: "Failed to delete recipe" });
    }
  });

  // Recipe Ingredients
  app.get("/api/recipes/:recipeId/ingredients", requireAuth, async (req, res) => {
    try {
      const { recipeId } = req.params;
      const recipeIngredientsList = await storage.getRecipeIngredients(recipeId, req.session.userId!);
      res.json(recipeIngredientsList);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch recipe ingredients" });
    }
  });

  app.post("/api/recipes/:recipeId/ingredients", requireAuth, async (req, res) => {
    try {
      const { recipeId } = req.params;
      const recipeIngredient = insertRecipeIngredientSchema.parse({ ...req.body, recipeId });
      const newRecipeIngredient = await storage.addRecipeIngredient(recipeIngredient, req.session.userId!);
      res.status(201).json(newRecipeIngredient);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid recipe ingredient data", errors: error.errors });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Recipe or ingredient not found" });
      } else {
        res.status(500).json({ message: "Failed to add recipe ingredient" });
      }
    }
  });

  app.put("/api/recipe-ingredients/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const recipeIngredient = insertRecipeIngredientSchema.partial().parse(req.body);
      const updated = await storage.updateRecipeIngredient(id, recipeIngredient, req.session.userId!);
      if (!updated) return res.status(404).json({ message: "Recipe ingredient not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid recipe ingredient data", errors: error.errors });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Recipe or ingredient not found" });
      } else {
        res.status(500).json({ message: "Failed to update recipe ingredient" });
      }
    }
  });

  app.delete("/api/recipe-ingredients/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteRecipeIngredient(id, req.session.userId!);
      if (!deleted) return res.status(404).json({ message: "Recipe ingredient not found" });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete recipe ingredient" });
    }
  });

  // ==================== INVENTORY ====================
  app.get("/api/inventory/low-stock", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const lowStockIngredients = await storage.getLowStockIngredients(userId);
      res.json(lowStockIngredients);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch low stock ingredients" });
    }
  });

  app.get("/api/inventory/logs", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { ingredientId } = req.query;
      const logs = await storage.getInventoryLogs(userId, ingredientId as string);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch inventory logs" });
    }
  });

  app.post("/api/inventory/logs", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const log = insertInventoryLogSchema.parse(req.body);
      const newLog = await storage.addInventoryLog(log, userId);
      res.status(201).json(newLog);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid inventory log data", errors: error.errors });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Ingredient not found" });
      } else {
        res.status(500).json({ message: "Failed to create inventory log" });
      }
    }
  });

  // ==================== STATS ====================
  app.get("/api/stats", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const stats = await storage.getStats(userId);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch statistics" });
    }
  });

  // ==================== COST CALCULATION ====================
  app.post("/api/recipes/:id/calculate-cost", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const { scalingFactor = 1 } = req.body;
      const recipe = await storage.getRecipe(id, req.session.userId!);
      if (!recipe) return res.status(404).json({ message: "Recipe not found" });

      let totalCost = 0;
      for (const ri of recipe.recipeIngredients) {
        const ingredientCost = Number(ri.ingredient.costPerUnit) * Number(ri.quantity) * scalingFactor;
        totalCost += ingredientCost;
      }

      res.json({
        totalCost: totalCost.toFixed(2),
        costPerServing: totalCost.toFixed(2),
        scalingFactor,
        servings: scalingFactor
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to calculate recipe cost" });
    }
  });

  // ==================== PRODUCTION PLANS ====================
  app.get("/api/production-plans", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const includeArchived = req.query.includeArchived === 'true';
      const plans = await storage.getProductionPlans(userId, includeArchived);
      res.json(plans);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch production plans" });
    }
  });

  app.get("/api/production-plans/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const plan = await storage.getProductionPlan(id, req.session.userId!);
      if (!plan) return res.status(404).json({ message: "Production plan not found" });
      res.json(plan);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch production plan" });
    }
  });

  app.post("/api/production-plans", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const plan = insertProductionPlanSchema.parse(req.body);
      const newPlan = await storage.createProductionPlan(plan, userId);
      res.status(201).json(newPlan);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid production plan data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create production plan" });
      }
    }
  });

  app.put("/api/production-plans/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const plan = insertProductionPlanSchema.partial().parse(req.body);
      const updated = await storage.updateProductionPlan(id, plan, req.session.userId!);
      if (!updated) return res.status(404).json({ message: "Production plan not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid production plan data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to update production plan" });
      }
    }
  });

  app.delete("/api/production-plans/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteProductionPlan(id, req.session.userId!);
      if (!deleted) return res.status(404).json({ message: "Production plan not found" });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete production plan" });
    }
  });

  app.get("/api/production-plans/:id/print", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const plan = await storage.getProductionPlan(id, req.session.userId!);
      if (!plan) return res.status(404).json({ message: "Production plan not found" });
      const [user, recipes,studio] = await Promise.all([
        storage.getUser(req.session.userId!),
        storage.getRecipes(req.session.userId!),
        req.session.userRole==="demo"?undefined:studioFor(req.session.userId!),
      ]);
      const html = renderProductionPlanPrint(
        plan,
        new Map(recipes.map((recipe) => [recipe.id, recipe])),
        (req.session.demoLanguage ?? user?.language) === "en" ? "en" : "pl",
        studio,
      );

      res.set("Cache-Control","private,no-store");
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate print view" });
    }
  });

  app.get("/api/production-plans-archived", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const plans = await storage.getArchivedProductionPlans(userId);
      res.json(plans);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch archived production plans" });
    }
  });

  app.put("/api/production-plans/:id/archive", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const archived = await storage.archiveProductionPlan(id, req.session.userId!);
      if (!archived) return res.status(404).json({ message: "Production plan not found" });
      res.json(archived);
    } catch (error) {
      res.status(500).json({ message: "Failed to archive production plan" });
    }
  });

  app.put("/api/production-plans/:id/unarchive", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const unarchived = await storage.unarchiveProductionPlan(id, req.session.userId!);
      if (!unarchived) return res.status(404).json({ message: "Production plan not found" });
      res.json(unarchived);
    } catch (error) {
      res.status(500).json({ message: "Failed to unarchive production plan" });
    }
  });

  app.post("/api/production-plans/:planId/recipes", requireAuth, async (req, res) => {
    try {
      const { planId } = req.params;
      const planRecipe = insertProductionPlanRecipeSchema.parse({ ...req.body, planId });
      const newPlanRecipe = await storage.addProductionPlanRecipe(planRecipe, req.session.userId!);
      res.status(201).json(newPlanRecipe);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid production plan recipe data", errors: error.errors });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Production plan or recipe not found" });
      } else {
        res.status(500).json({ message: "Failed to add recipe to production plan" });
      }
    }
  });

  app.put("/api/production-plan-recipes/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const planRecipe = insertProductionPlanRecipeSchema.partial().parse(req.body);
      const updated = await storage.updateProductionPlanRecipe(id, planRecipe, req.session.userId!);
      if (!updated) return res.status(404).json({ message: "Production plan recipe not found" });
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid production plan recipe data", errors: error.errors });
      } else if (isOwnershipError(error)) {
        res.status(404).json({ message: "Production plan or recipe not found" });
      } else {
        res.status(500).json({ message: "Failed to update production plan recipe" });
      }
    }
  });

  app.delete("/api/production-plan-recipes/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteProductionPlanRecipe(id, req.session.userId!);
      if (!deleted) return res.status(404).json({ message: "Production plan recipe not found" });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete production plan recipe" });
    }
  });

  // Nutrition
  app.get("/api/recipes/:id/nutrition", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const nutrition = await storage.getRecipeNutrition(id, req.session.userId!);
      if (!nutrition) return res.status(404).json({ message: "Recipe not found" });
      res.json(nutrition);
    } catch (error) {
      res.status(500).json({ message: "Failed to calculate nutrition" });
    }
  });

  // Register AI chat routes
  registerChatRoutes(app);
  registerAIRoutes(app);

  const httpServer = createServer(app);
  return httpServer;
}
