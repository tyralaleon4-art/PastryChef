import {accessSnapshot} from "./owner";
import { annualPlan } from "@shared/subscription";
import { seedCatalog } from "./catalog";
import { 
  users,accessHistory,
  categories, 
  ingredientCategories,
  ingredients, 
  recipes, 
  recipeIngredients, 
  recipeSubrecipes,
  inventoryLogs,
  productionPlans,
  productionPlanRecipes,
  type User, 
  type InsertUser,
  type Category,
  type InsertCategory,
  type IngredientCategory,
  type InsertIngredientCategory,
  type Ingredient,
  type InsertIngredient,
  type Recipe,
  type InsertRecipe,
  type RecipeIngredient,
  type InsertRecipeIngredient,
  type RecipeSubrecipe,
  type InsertRecipeSubrecipe,
  type RecipeSubrecipeWithChild,
  type InventoryLog,
  type InsertInventoryLog,
  type ProductionPlan,
  type InsertProductionPlan,
  type ProductionPlanRecipe,
  type InsertProductionPlanRecipe,
  type RecipeWithDetails,
  type IngredientWithStock,
  type ProductionPlanWithDetails
} from "@shared/schema";
import { recipeNutrition } from "@shared/recipeNutrition";
import { hasRecipeCycle } from "@shared/recipeMetrics";
import { db } from "./db";
import { eq, ilike, and, lt, desc, asc, sql, inArray, type SQL } from "drizzle-orm";
import { findSimilarIngredients, type IngredientSuggestion } from "@shared/ingredient-similarity";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser,actor?:string): Promise<User>;
  updateUser(id: string, data: Partial<InsertUser>): Promise<User | undefined>;
  deleteUser(id: string): Promise<boolean>;
  getAllUsers(): Promise<User[]>;

  // Categories
  getCategories(userId: string): Promise<Category[]>;
  createCategory(category: InsertCategory, userId: string): Promise<Category>;
  updateCategory(id: string, category: Partial<InsertCategory>, userId: string): Promise<Category | undefined>;
  deleteCategory(id: string, userId: string): Promise<boolean>;

  // Ingredient Categories (private to each account)
  getIngredientCategories(userId: string): Promise<IngredientCategory[]>;
  createIngredientCategory(category: InsertIngredientCategory, userId: string): Promise<IngredientCategory>;
  updateIngredientCategory(id: string, category: Partial<InsertIngredientCategory>, userId: string): Promise<IngredientCategory | undefined>;
  getIngredientCategoryUsage(id: string, userId: string): Promise<number | undefined>;
  deleteIngredientCategory(id: string, userId: string, replacementCategoryId?: string | null): Promise<boolean>;

  // Ingredients (private to each account)
  getIngredients(userId: string, search?: string): Promise<IngredientWithStock[]>;
  getSimilarIngredients(userId: string, input: { name: string; unit: string; supplier?: string; excludeId?: string }): Promise<IngredientSuggestion[]>;
  getIngredient(id: string, userId: string): Promise<Ingredient | undefined>;
  createIngredient(ingredient: InsertIngredient, userId: string): Promise<Ingredient>;
  updateIngredient(id: string, ingredient: Partial<InsertIngredient>, userId: string): Promise<Ingredient | undefined>;
  deleteIngredient(id: string, userId: string): Promise<boolean>;

  // Recipes
  getRecipes(userId: string, search?: string, categoryId?: string): Promise<RecipeWithDetails[]>;
  getRecipe(id: string, userId: string): Promise<RecipeWithDetails | undefined>;
  createRecipe(recipe: InsertRecipe, userId: string): Promise<Recipe>;
  updateRecipe(id: string, recipe: Partial<InsertRecipe>, userId: string): Promise<Recipe | undefined>;
  createRecipeWithIngredients(
    recipe: InsertRecipe,
    recipeIngredients: InsertRecipeIngredient[],
    userId: string,
    subrecipesList?: Array<Pick<InsertRecipeSubrecipe, "childRecipeId" | "quantity" | "unit">>,
  ): Promise<RecipeWithDetails>;
  updateRecipeWithIngredients(
    id: string,
    recipe: Partial<InsertRecipe>,
    recipeIngredients: InsertRecipeIngredient[] | undefined,
    userId: string,
    subrecipesList?: Array<Pick<InsertRecipeSubrecipe, "childRecipeId" | "quantity" | "unit">>,
  ): Promise<RecipeWithDetails | undefined>;
  duplicateRecipe(id: string, userId: string): Promise<RecipeWithDetails | undefined>;
  deleteRecipe(id: string, userId: string): Promise<boolean>;
  transferRecipes(sourceUserId: string, targetUserId: string): Promise<{ imported: number; skipped: number; total: number }>;

  // Recipe Subrecipes
  getRecipeSubrecipes(recipeId: string, userId: string): Promise<RecipeSubrecipeWithChild[]>;
  addRecipeSubrecipe(subrecipe: InsertRecipeSubrecipe, userId: string): Promise<RecipeSubrecipe>;
  updateRecipeSubrecipe(id: string, subrecipe: Partial<InsertRecipeSubrecipe>, userId: string): Promise<RecipeSubrecipe | undefined>;
  deleteRecipeSubrecipe(id: string, userId: string): Promise<boolean>;

  // Recipe Ingredients
  getRecipeIngredients(recipeId: string, userId: string): Promise<(RecipeIngredient & { ingredient: Ingredient })[]>;
  addRecipeIngredient(recipeIngredient: InsertRecipeIngredient, userId: string): Promise<RecipeIngredient>;
  updateRecipeIngredient(id: string, recipeIngredient: Partial<InsertRecipeIngredient>, userId: string): Promise<RecipeIngredient | undefined>;
  deleteRecipeIngredient(id: string, userId: string): Promise<boolean>;
  replaceRecipeIngredients(recipeId: string, ingredients: InsertRecipeIngredient[], userId: string): Promise<RecipeIngredient[]>;

  // Inventory
  getLowStockIngredients(userId: string): Promise<IngredientWithStock[]>;
  getInventoryLogs(userId: string, ingredientId?: string): Promise<(InventoryLog & { ingredient: Ingredient })[]>;
  addInventoryLog(log: InsertInventoryLog, userId: string): Promise<InventoryLog>;

  // Production Plans
  getProductionPlans(userId: string, includeArchived?: boolean): Promise<ProductionPlanWithDetails[]>;
  getArchivedProductionPlans(userId: string): Promise<ProductionPlanWithDetails[]>;
  getProductionPlan(id: string, userId: string): Promise<ProductionPlanWithDetails | undefined>;
  createProductionPlan(plan: InsertProductionPlan, userId: string): Promise<ProductionPlan>;
  updateProductionPlan(id: string, plan: Partial<InsertProductionPlan>, userId: string): Promise<ProductionPlan | undefined>;
  archiveProductionPlan(id: string, userId: string): Promise<ProductionPlan | undefined>;
  unarchiveProductionPlan(id: string, userId: string): Promise<ProductionPlan | undefined>;
  deleteProductionPlan(id: string, userId: string): Promise<boolean>;

  // Production Plan Recipes
  addProductionPlanRecipe(planRecipe: InsertProductionPlanRecipe, userId: string): Promise<ProductionPlanRecipe>;
  updateProductionPlanRecipe(id: string, planRecipe: Partial<InsertProductionPlanRecipe>, userId: string): Promise<ProductionPlanRecipe | undefined>;
  deleteProductionPlanRecipe(id: string, userId: string): Promise<boolean>;

  // Statistics
  getStats(userId: string): Promise<{
    totalRecipes: number;
    activeIngredients: number;
    lowStockItems: number;
    totalCategories: number;
  }>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(
      sql`lower(${users.username}) = lower(${username})`
    );
    return user || undefined;
  }

  async registerTrial(username: string, email: string, passwordHash: string, displayName: string | null, accepted: string | null = null) {
    return db.transaction(async tx => {
      // Serialize public signups so case variants cannot race each other.
      await tx.execute(sql`select pg_advisory_xact_lock(3784162)`);
      const [taken] = await tx.select({ id: users.id }).from(users)
        .where(sql`lower(trim(${users.username})) = ${username}`).limit(1);
      if (taken) return "USERNAME_TAKEN" as const;
      const [duplicate] = await tx.select({ id: users.id }).from(users)
        .where(sql`lower(trim(${users.email})) = ${email}`).limit(1);
      if (duplicate) return "EMAIL_TAKEN" as const;
      const [account] = await tx.insert(users).values({
        username, email, displayName, password: passwordHash, role: "user", subscriptionStatus: "trial",trialStartedAt:new Date(),
        termsVersion: accepted, termsAcceptedAt: accepted ? new Date() : null,
        subscriptionExpiresAt: new Date(Date.now() + annualPlan.trialDays * 86400000),
      }).onConflictDoNothing().returning();
      if (!account) return "USERNAME_TAKEN" as const;
      await seedCatalog(tx, account.id);
      return account;
    });
  }

  async createUser(insertUser: InsertUser,actor?:string): Promise<User> {
    return db.transaction(async tx => {
      const [user] = await tx.insert(users).values(insertUser).returning();
      await seedCatalog(tx, user.id);
      if(actor)await tx.insert(accessHistory).values({actor,target:user.id,after:accessSnapshot(user)});
      return user;
    });
  }

  async updateUser(id: string, data: Partial<InsertUser>): Promise<User | undefined> {
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated || undefined;
  }

  async deleteUser(id: string): Promise<boolean> {
    const result = await db.delete(users).where(eq(users.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  async getAllUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(asc(users.createdAt));
  }

  async getCategories(userId: string): Promise<Category[]> {
    return await db.select().from(categories)
      .where(eq(categories.userId, userId))
      .orderBy(asc(categories.name));
  }

  async createCategory(category: InsertCategory, userId: string): Promise<Category> {
    const [newCategory] = await db.insert(categories).values({ ...category, userId }).returning();
    return newCategory;
  }

  async updateCategory(id: string, category: Partial<InsertCategory>, userId: string): Promise<Category | undefined> {
    const [updated] = await db.update(categories).set(category)
      .where(and(eq(categories.id, id), eq(categories.userId, userId)))
      .returning();
    return updated || undefined;
  }

  async deleteCategory(id: string, userId: string): Promise<boolean> {
    const result = await db.delete(categories)
      .where(and(eq(categories.id, id), eq(categories.userId, userId)));
    return (result.rowCount ?? 0) > 0;
  }

  async getIngredientCategories(userId: string): Promise<IngredientCategory[]> {
    return await db.select().from(ingredientCategories).where(eq(ingredientCategories.userId, userId))
      .orderBy(asc(ingredientCategories.name));
  }

  async createIngredientCategory(category: InsertIngredientCategory, userId: string): Promise<IngredientCategory> {
    const [newCategory] = await db.insert(ingredientCategories).values({ ...category, userId }).returning();
    return newCategory;
  }

  async updateIngredientCategory(id: string, category: Partial<InsertIngredientCategory>, userId: string): Promise<IngredientCategory | undefined> {
    const [updated] = await db.update(ingredientCategories).set(category)
      .where(and(eq(ingredientCategories.id, id), eq(ingredientCategories.userId, userId)))
      .returning();
    return updated || undefined;
  }

  async getIngredientCategoryUsage(id: string, userId: string): Promise<number | undefined> {
    const [category] = await db.select({ id: ingredientCategories.id })
      .from(ingredientCategories)
      .where(and(eq(ingredientCategories.id, id), eq(ingredientCategories.userId, userId)));
    if (!category) return undefined;
    const [result] = await db.select({ count: sql<number>`count(*)` }).from(ingredients)
      .where(and(eq(ingredients.categoryId, id), eq(ingredients.userId, userId)));
    return Number(result?.count ?? 0);
  }

  async deleteIngredientCategory(id: string, userId: string, replacementCategoryId?: string | null): Promise<boolean> {
    return await db.transaction(async (tx) => {
      const [category] = await tx.select({ id: ingredientCategories.id }).from(ingredientCategories)
        .where(and(eq(ingredientCategories.id, id), eq(ingredientCategories.userId, userId)));
      if (!category) return false;
      if (replacementCategoryId) {
        const [replacement] = await tx.select({ id: ingredientCategories.id }).from(ingredientCategories)
          .where(and(eq(ingredientCategories.id, replacementCategoryId), eq(ingredientCategories.userId, userId)));
        if (!replacement) return false;
      }
      await tx.update(ingredients).set({ categoryId: replacementCategoryId ?? null })
        .where(and(eq(ingredients.categoryId, id), eq(ingredients.userId, userId)));
      const result = await tx.delete(ingredientCategories)
        .where(and(eq(ingredientCategories.id, id), eq(ingredientCategories.userId, userId)));
      return (result.rowCount ?? 0) > 0;
    });
  }

  // ── Normalize null JSON arrays from legacy DB rows ─────────────────────────
  private normalizeIngredient<T extends Ingredient>(ing: T): T {
    return { ...ing, allergens: ing.allergens ?? [] };
  }

  private normalizeRecipe<T extends Recipe>(r: T): T {
    const { publicShareToken, ...fields } = r as T & { publicShareToken?: string | null };
    return { ...fields, isShared: Boolean(publicShareToken), allergens: r.allergens ?? [], instructions: r.instructions ?? [] } as T;
  }

  private normalizePlanRecipe<T extends { completedIngredients: string[] | null; completedInstructions: number[] | null }>(pr: T): T {
    return {
      ...pr,
      completedIngredients: pr.completedIngredients ?? [],
      completedInstructions: pr.completedInstructions ?? [],
    };
  }
  // ───────────────────────────────────────────────────────────────────────────

  private async assertOwnedIngredientCategory(userId: string, categoryId: string | null | undefined): Promise<void> {
    if (!categoryId) return;
    const [category] = await db.select({ id: ingredientCategories.id }).from(ingredientCategories)
      .where(and(eq(ingredientCategories.id, categoryId), eq(ingredientCategories.userId, userId)));
    if (!category) throw new Error("Ingredient category not found");
  }
  private async assertOwnedRecipeCategory(categoryId: string | null | undefined, userId: string): Promise<void> {
    if (!categoryId) return;
    const [category] = await db.select({ id: categories.id }).from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));
    if (!category) throw new Error("Recipe category does not belong to user");
  }

  async getSimilarIngredients(userId: string, input: { name: string; unit: string; supplier?: string; excludeId?: string }): Promise<IngredientSuggestion[]> {
    // Never suggest ingredients from another account.
    const candidates = await db.select({
      id: ingredients.id, name: ingredients.name, unit: ingredients.unit, supplier: ingredients.supplier,
    }).from(ingredients).where(eq(ingredients.userId, userId));
    return findSimilarIngredients(candidates, input);
  }

  async getIngredients(userId: string, search?: string): Promise<IngredientWithStock[]> {
    const results = await db.query.ingredients.findMany({
      where: and(eq(ingredients.userId, userId), search ? ilike(ingredients.name, `%${search}%`) : undefined),
      with: {
        category: true
      },
      orderBy: asc(ingredients.name)
    });
    
    return results.map(ingredient => ({
      ...this.normalizeIngredient(ingredient),
      stockStatus: this.determineStockStatus(ingredient)
    }));
  }

  private determineStockStatus(ingredient: Ingredient): "low" | "normal" | "expired" {
    if (ingredient.expiryDate && new Date(ingredient.expiryDate) < new Date()) {
      return "expired";
    }
    if (Number(ingredient.currentStock) <= Number(ingredient.minimumStock)) {
      return "low";
    }
    return "normal";
  }

  async getIngredient(id: string, userId: string): Promise<Ingredient | undefined> {
    const [ingredient] = await db.select().from(ingredients).where(and(eq(ingredients.id, id), eq(ingredients.userId, userId)));
    return ingredient ? this.normalizeIngredient(ingredient) : undefined;
  }

  async createIngredient(ingredient: InsertIngredient, userId: string): Promise<Ingredient> {
    await this.assertOwnedIngredientCategory(userId, ingredient.categoryId);
    const [newIngredient] = await db.insert(ingredients).values({
      ...ingredient,
      userId,
      allergens: ingredient.allergens ?? []
    }).returning();
    return newIngredient;
  }

  async updateIngredient(id: string, ingredient: Partial<InsertIngredient>, userId: string): Promise<Ingredient | undefined> {
    if (ingredient.categoryId !== undefined) {
      await this.assertOwnedIngredientCategory(userId, ingredient.categoryId);
    }
    const updateData: Partial<typeof ingredients.$inferInsert> = { ...ingredient };
    if (ingredient.allergens !== undefined) updateData.allergens = ingredient.allergens;
    const [updated] = await db.update(ingredients).set(updateData)
      .where(and(eq(ingredients.id, id), eq(ingredients.userId, userId))).returning();
    return updated || undefined;
  }

  async deleteIngredient(id: string, userId: string): Promise<boolean> {
    const result = await db.delete(ingredients).where(and(eq(ingredients.id, id), eq(ingredients.userId, userId)));
    return (result.rowCount ?? 0) > 0;
  }

  private normalizeRecipeWithDetails(r: any): RecipeWithDetails {
    return {
      ...this.normalizeRecipe(r),
      recipeIngredients: (r.recipeIngredients || []).map((ri: any) => ({
        ...ri,
        ingredient: this.normalizeIngredient(ri.ingredient),
      })),
      recipeSubrecipes: (r.recipeSubrecipes || []).map((sr: any) => ({
        ...sr,
        childRecipe: sr.childRecipe
          ? {
              ...this.normalizeRecipe(sr.childRecipe),
              recipeIngredients: (sr.childRecipe.recipeIngredients || []).map((ri: any) => ({
                ...ri,
                ingredient: this.normalizeIngredient(ri.ingredient),
              })),
            }
          : sr.childRecipe,
      })),
    };
  }

  private async assertValidSubrecipes(
    tx: any,
    parentRecipeId: string,
    subrecipesList: Array<{ childRecipeId: string; quantity: string; unit?: string }>,
    userId: string,
  ): Promise<void> {
    if (!subrecipesList.length) return;
    const childIds = Array.from(new Set(subrecipesList.map((s) => s.childRecipeId)));
    const ownedChildren = await tx
      .select({ id: recipes.id })
      .from(recipes)
      .where(and(inArray(recipes.id, childIds), eq(recipes.userId, userId), eq(recipes.isActive, true))).for("share");
    if (ownedChildren.length !== childIds.length) {
      throw new Error("Subrecipe does not belong to user");
    }

    const userRecipeIds = (
      await tx.select({ id: recipes.id }).from(recipes).where(eq(recipes.userId, userId))
    ).map((r: { id: string }) => r.id);

    const existingEdges = userRecipeIds.length
      ? await tx
          .select({
            parentRecipeId: recipeSubrecipes.parentRecipeId,
            childRecipeId: recipeSubrecipes.childRecipeId,
          })
          .from(recipeSubrecipes)
          .where(inArray(recipeSubrecipes.parentRecipeId, userRecipeIds))
      : [];

    if (hasRecipeCycle(parentRecipeId, childIds, existingEdges)) {
      throw new Error("Recipe cycle detected");
    }
  }

  async getRecipes(userId: string, search?: string, categoryId?: string): Promise<RecipeWithDetails[]> {
    let whereConditions: any[] = [eq(recipes.isActive, true), eq(recipes.userId, userId)];
    
    if (search) {
      whereConditions.push(ilike(recipes.name, `%${search}%`));
    }
    
    if (categoryId) {
      whereConditions.push(eq(recipes.categoryId, categoryId));
    }

    const results = await db.query.recipes.findMany({
      where: and(...whereConditions),
      with: {
        category: true,
        recipeIngredients: {
          with: {
            ingredient: true
          }
        },
        recipeSubrecipes: {
          with: {
            childRecipe: {
              with: {
                recipeIngredients: {
                  with: {
                    ingredient: true
                  }
                }
              }
            }
          }
        }
      },
      orderBy: desc(recipes.updatedAt)
    });

    return results.map(r => this.normalizeRecipeWithDetails(r));
  }

  async getRecipeNutrition(id: string, userId: string) {
    // UNION visits each owned recipe once, including shared dependencies and legacy cycles.
    const graph = await db.query.recipes.findMany({
      where: inArray(recipes.id, sql`(
        WITH RECURSIVE parts(id) AS (
          SELECT r.id FROM recipes r WHERE r.id = ${id} AND r.user_id = ${userId} AND r.is_active
          UNION
          SELECT child.id FROM parts
          JOIN recipe_subrecipes link ON link.parent_recipe_id = parts.id
          JOIN recipes child ON child.id = link.child_recipe_id AND child.user_id = ${userId}
        ) SELECT id FROM parts
      )`),
      columns: { id: true, totalYieldGrams: true },
      with: { recipeIngredients: { with: { ingredient: true } }, recipeSubrecipes: true },
    });
    if (!graph.length) return undefined;
    return recipeNutrition(id, new Map(graph.map(r => [r.id, r])));
  }

  async getRecipe(id: string, userId: string): Promise<RecipeWithDetails | undefined> {
    const result = await db.query.recipes.findFirst({
      where: and(eq(recipes.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true)),
      with: {
        category: true,
        recipeIngredients: {
          with: {
            ingredient: true
          }
        },
        recipeSubrecipes: {
          with: {
            childRecipe: {
              with: {
                recipeIngredients: {
                  with: {
                    ingredient: true
                  }
                }
              }
            }
          }
        }
      }
    });

    if (!result) return undefined;
    return this.normalizeRecipeWithDetails(result);
  }

  async createRecipe(recipe: InsertRecipe, userId: string): Promise<Recipe> {
    await this.assertOwnedRecipeCategory(recipe.categoryId, userId);
    const [newRecipe] = await db.insert(recipes).values({
      ...recipe,
      userId,
      allergens: recipe.allergens ?? [],
      instructions: recipe.instructions ?? []
    }).returning();
    return newRecipe;
  }

  async updateRecipe(id: string, recipe: Partial<InsertRecipe>, userId: string): Promise<Recipe | undefined> {
    if (recipe.categoryId !== undefined) await this.assertOwnedRecipeCategory(recipe.categoryId, userId);
    const updateData: Partial<typeof recipes.$inferInsert> = { ...recipe, updatedAt: new Date() };
    if (recipe.isActive === false) updateData.publicShareToken = null;
    if (recipe.allergens !== undefined) updateData.allergens = recipe.allergens;
    if (recipe.instructions !== undefined) updateData.instructions = recipe.instructions;
    const [updated] = await db.update(recipes).set(updateData).where(and(eq(recipes.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true))).returning();
    return updated || undefined;
  }

  async createRecipeWithIngredients(
    recipe: InsertRecipe,
    ingredientsList: InsertRecipeIngredient[],
    userId: string,
    subrecipesList?: Array<Pick<InsertRecipeSubrecipe, "childRecipeId" | "quantity" | "unit">>,
  ): Promise<RecipeWithDetails> {
    const recipeId = await db.transaction(async tx => {
      if (recipe.categoryId) {
        const [category] = await tx.select({ id: categories.id }).from(categories)
          .where(and(eq(categories.id, recipe.categoryId), eq(categories.userId, userId)));
        if (!category) throw new Error("Recipe category does not belong to user");
      }
      for (const item of ingredientsList) {
        const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients)
          .where(and(eq(ingredients.id, item.ingredientId), eq(ingredients.userId, userId)));
        if (!ingredient) throw new Error("Ingredient does not belong to user");
      }
      const [created] = await tx.insert(recipes).values({
        ...recipe,
        userId,
        allergens: recipe.allergens ?? [],
        instructions: recipe.instructions ?? [],
      }).returning({ id: recipes.id });
      if (ingredientsList.length) {
        await tx.insert(recipeIngredients).values(ingredientsList.map(item => ({
          ...item,
          recipeId: created.id,
        })));
      }
      if (subrecipesList && subrecipesList.length) {
        await this.assertValidSubrecipes(tx, created.id, subrecipesList, userId);
        await tx.insert(recipeSubrecipes).values(subrecipesList.map(item => ({
          parentRecipeId: created.id,
          childRecipeId: item.childRecipeId,
          quantity: item.quantity,
          unit: item.unit || "g",
        })));
      }
      return created.id;
    });
    const created = await this.getRecipe(recipeId, userId);
    if (!created) throw new Error("Created recipe could not be loaded");
    return created;
  }

  async updateRecipeWithIngredients(
    id: string,
    recipe: Partial<InsertRecipe>,
    ingredientsList: InsertRecipeIngredient[] | undefined,
    userId: string,
    subrecipesList?: Array<Pick<InsertRecipeSubrecipe, "childRecipeId" | "quantity" | "unit">>,
  ): Promise<RecipeWithDetails | undefined> {
    const updatedId = await db.transaction(async tx => {
      const [existing] = await tx.select({ id: recipes.id }).from(recipes)
        .where(and(eq(recipes.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      if (!existing) return undefined;
      if (recipe.categoryId !== undefined && recipe.categoryId !== null) {
        const [category] = await tx.select({ id: categories.id }).from(categories)
          .where(and(eq(categories.id, recipe.categoryId), eq(categories.userId, userId)));
        if (!category) throw new Error("Recipe category does not belong to user");
      }
      if (ingredientsList) {
        for (const item of ingredientsList) {
          const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients)
            .where(and(eq(ingredients.id, item.ingredientId), eq(ingredients.userId, userId)));
          if (!ingredient) throw new Error("Ingredient does not belong to user");
        }
      }
      if (subrecipesList !== undefined) {
        await this.assertValidSubrecipes(tx, id, subrecipesList, userId);
      }
      const updateData: Partial<typeof recipes.$inferInsert> = { ...recipe, updatedAt: new Date() };
      if (recipe.isActive === false) updateData.publicShareToken = null;
      if (recipe.allergens !== undefined) updateData.allergens = recipe.allergens;
      if (recipe.instructions !== undefined) updateData.instructions = recipe.instructions;
      const [updated] = await tx.update(recipes).set(updateData)
        .where(and(eq(recipes.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true)))
        .returning({ id: recipes.id });
      if (!updated) throw new Error("Recipe no longer belongs to user");
      if (ingredientsList) {
        await tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id));
        if (ingredientsList.length) {
          await tx.insert(recipeIngredients).values(ingredientsList.map(item => ({ ...item, recipeId: id })));
        }
      }
      if (subrecipesList !== undefined) {
        await tx.delete(recipeSubrecipes).where(eq(recipeSubrecipes.parentRecipeId, id));
        if (subrecipesList.length) {
          await tx.insert(recipeSubrecipes).values(subrecipesList.map(item => ({
            parentRecipeId: id,
            childRecipeId: item.childRecipeId,
            quantity: item.quantity,
            unit: item.unit || "g",
          })));
        }
      }
      return id;
    });
    return updatedId ? await this.getRecipe(updatedId, userId) : undefined;
  }

  async duplicateRecipe(id: string, userId: string): Promise<RecipeWithDetails | undefined> {
    const source = await this.getRecipe(id, userId);
    if (!source || !source.isActive) return undefined;

    const newRecipeId = await db.transaction(async tx => {
      const [created] = await tx.insert(recipes).values({
        userId,
        name: `${source.name} (kopia)`,
        description: source.description,
        categoryId: source.categoryId,
        instructions: source.instructions ?? [],
        imageUrl: source.imageUrl,
        allergens: source.allergens ?? [],
        isVegan: source.isVegan,
        isGlutenFree: source.isGlutenFree,
        isLactoseFree: source.isLactoseFree,
        isActive: true,
        servings: source.servings,
        totalYieldGrams: source.totalYieldGrams,
      }).returning({ id: recipes.id });

      if (source.recipeIngredients.length) {
        await tx.insert(recipeIngredients).values(source.recipeIngredients.map(ri => ({
          recipeId: created.id,
          ingredientId: ri.ingredientId,
          quantity: ri.quantity,
          unit: ri.unit,
          notes: ri.notes,
        })));
      }

      if (source.recipeSubrecipes && source.recipeSubrecipes.length) {
        await this.assertValidSubrecipes(tx, created.id, source.recipeSubrecipes, userId);
        await tx.insert(recipeSubrecipes).values(source.recipeSubrecipes.map(sr => ({
          parentRecipeId: created.id,
          childRecipeId: sr.childRecipeId,
          quantity: sr.quantity,
          unit: sr.unit || "g",
        })));
      }

      return created.id;
    });

    return this.getRecipe(newRecipeId, userId);
  }

  async getRecipeSubrecipes(recipeId: string, userId: string): Promise<RecipeSubrecipeWithChild[]> {
    const [recipe] = await db.select({ id: recipes.id }).from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId), eq(recipes.isActive, true)));
    if (!recipe) return [];
    const results = await db.query.recipeSubrecipes.findMany({
      where: eq(recipeSubrecipes.parentRecipeId, recipeId),
      with: {
        childRecipe: {
          with: {
            recipeIngredients: {
              with: { ingredient: true }
            }
          }
        }
      }
    });
    return results.map((sr: any) => ({
      ...sr,
      childRecipe: {
        ...this.normalizeRecipe(sr.childRecipe),
        recipeIngredients: (sr.childRecipe.recipeIngredients || []).map((ri: any) => ({
          ...ri,
          ingredient: this.normalizeIngredient(ri.ingredient),
        })),
      },
    }));
  }

  async addRecipeSubrecipe(subrecipe: InsertRecipeSubrecipe, userId: string): Promise<RecipeSubrecipe> {
    return db.transaction(async tx => {
      const [parent] = await tx.select({ id: recipes.id }).from(recipes)
        .where(and(eq(recipes.id, subrecipe.parentRecipeId), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      if (!parent) throw new Error("Parent recipe does not belong to user");

      const existingForParent = await tx
        .select({ childRecipeId: recipeSubrecipes.childRecipeId, quantity: recipeSubrecipes.quantity, unit: recipeSubrecipes.unit })
        .from(recipeSubrecipes)
        .where(eq(recipeSubrecipes.parentRecipeId, subrecipe.parentRecipeId));

      await this.assertValidSubrecipes(
        tx,
        subrecipe.parentRecipeId,
        [...existingForParent, { childRecipeId: subrecipe.childRecipeId, quantity: subrecipe.quantity, unit: subrecipe.unit }],
        userId,
      );

      const [created] = await tx.insert(recipeSubrecipes).values({
        parentRecipeId: subrecipe.parentRecipeId,
        childRecipeId: subrecipe.childRecipeId,
        quantity: subrecipe.quantity,
        unit: subrecipe.unit || "g",
      }).returning();
      return created;
    });
  }

  async updateRecipeSubrecipe(id: string, subrecipe: Partial<InsertRecipeSubrecipe>, userId: string): Promise<RecipeSubrecipe | undefined> {
    return db.transaction(async tx => {
      const [existing] = await tx
        .select({
          id: recipeSubrecipes.id,
          parentRecipeId: recipeSubrecipes.parentRecipeId,
          childRecipeId: recipeSubrecipes.childRecipeId,
          quantity: recipeSubrecipes.quantity,
          unit: recipeSubrecipes.unit,
        })
        .from(recipeSubrecipes)
        .innerJoin(recipes, eq(recipeSubrecipes.parentRecipeId, recipes.id))
        .where(and(eq(recipeSubrecipes.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      if (!existing) return undefined;

      const nextChildId = subrecipe.childRecipeId ?? existing.childRecipeId;
      if (nextChildId !== existing.childRecipeId) {
        const siblings = await tx
          .select({ id: recipeSubrecipes.id, childRecipeId: recipeSubrecipes.childRecipeId, quantity: recipeSubrecipes.quantity, unit: recipeSubrecipes.unit })
          .from(recipeSubrecipes)
          .where(eq(recipeSubrecipes.parentRecipeId, existing.parentRecipeId));
        const nextList = siblings.map((s: any) =>
          s.id === id ? { childRecipeId: nextChildId, quantity: subrecipe.quantity ?? s.quantity, unit: subrecipe.unit ?? s.unit } : s
        );
        await this.assertValidSubrecipes(tx, existing.parentRecipeId, nextList, userId);
      }

      const [updated] = await tx.update(recipeSubrecipes)
        .set({
          ...(subrecipe.childRecipeId !== undefined ? { childRecipeId: subrecipe.childRecipeId } : {}),
          ...(subrecipe.quantity !== undefined ? { quantity: subrecipe.quantity } : {}),
          ...(subrecipe.unit !== undefined ? { unit: subrecipe.unit } : {}),
        })
        .where(eq(recipeSubrecipes.id, id))
        .returning();
      return updated;
    });
  }

  async deleteRecipeSubrecipe(id: string, userId: string): Promise<boolean> {
    const [existing] = await db
      .select({ id: recipeSubrecipes.id })
      .from(recipeSubrecipes)
      .innerJoin(recipes, eq(recipeSubrecipes.parentRecipeId, recipes.id))
      .where(and(eq(recipeSubrecipes.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true)));
    if (!existing) return false;
    const result = await db.delete(recipeSubrecipes).where(eq(recipeSubrecipes.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  async deleteRecipe(id: string, userId: string): Promise<boolean> {
    return db.transaction(async tx => {
      const [owned] = await tx.select({id:recipes.id}).from(recipes)
        .where(and(eq(recipes.id,id),eq(recipes.userId,userId),eq(recipes.isActive,true))).for("update");
      if (!owned) return false;
      // Protect plans (including archives) and parents still eligible for restoration.
      const [plan] = await tx.select({id:productionPlanRecipes.id}).from(productionPlanRecipes)
        .where(eq(productionPlanRecipes.recipeId,id)).limit(1);
      const [parent] = await tx.select({id:recipes.id}).from(recipeSubrecipes)
        .innerJoin(recipes,eq(recipeSubrecipes.parentRecipeId,recipes.id))
        .where(and(eq(recipeSubrecipes.childRecipeId,id),sql`(${recipes.isActive} OR ${recipes.deletedAt} > now() - interval '720 hours')`)).limit(1);
      if (plan || parent) throw new Error(plan ? "PLAN_IN_USE" : "SUBRECIPE_IN_USE");
      await tx.update(recipes).set({isActive:false,deletedAt:sql`now()`,publicShareToken:null}).where(eq(recipes.id,id));
      return true;
    });
  }

  async transferRecipes(sourceUserId: string, targetUserId: string): Promise<{ imported: number; skipped: number; total: number }> {
    return db.transaction(async tx => {
      const sourceUser = await tx.query.users.findFirst({ where: eq(users.id, sourceUserId) });
      const targetUser = await tx.query.users.findFirst({ where: eq(users.id, targetUserId) });
      if (!sourceUser || !targetUser) throw new Error("Source or target user not found");
      if (sourceUserId === targetUserId) throw new Error("Source and target users must be different");

      const sourceRecipes = await tx.query.recipes.findMany({
        where: and(eq(recipes.userId, sourceUserId), eq(recipes.isActive, true)),
        with: {
          category: true,
          recipeIngredients: true,
          recipeSubrecipes: true,
        },
        orderBy: asc(recipes.createdAt),
      });
      const targetRecipes = await tx.select({ id: recipes.id, name: recipes.name }).from(recipes)
        .where(and(eq(recipes.userId, targetUserId), eq(recipes.isActive, true)));
      const targetByName = new Map(targetRecipes.map(r => [r.name.toLocaleLowerCase(), r.id]));
      const targetIds = new Map<string, string>();
      const created = new Set<string>();

      const targetRecipeCategories = await tx.select().from(categories).where(eq(categories.userId, targetUserId));
      const recipeCategoryBySignature = new Map<string, string>(targetRecipeCategories.map((category: Category) => [
        `${category.name.toLocaleLowerCase()}\u0000${category.description ?? ""}`,
        category.id,
      ]));
      const recipeCategoryNames = new Set<string>(targetRecipeCategories.map((category: Category) => category.name.toLocaleLowerCase()));
      const copiedRecipeCategoryIds = new Map<string, string>();
      const uniqueName = (baseName: string, existingNames: Set<string>): string => {
        if (!existingNames.has(baseName.toLocaleLowerCase())) return baseName;
        const sourceLabel = sourceUser.displayName || sourceUser.username;
        let candidate = `${baseName} (${sourceLabel})`;
        let suffix = 2;
        while (existingNames.has(candidate.toLocaleLowerCase())) {
          candidate = `${baseName} (${sourceLabel} ${suffix++})`;
        }
        return candidate;
      };

      // Match only equivalent ingredients; a recipient's price is never overwritten.
      const sourceItems = await tx.select().from(ingredients).where(eq(ingredients.userId, sourceUserId));
      const targetItems = await tx.select().from(ingredients).where(eq(ingredients.userId, targetUserId));
      const signature = (i: Ingredient) => JSON.stringify([
        i.name.trim().toLowerCase(), i.unit, i.supplier, [...(i.allergens ?? [])].sort(),
        i.isVegan, i.isGlutenFree, i.isLactoseFree, i.densityGPerMl, i.weightPerPieceG,
        i.caloriesPer100g, i.proteinPer100g, i.fatPer100g, i.carbsPer100g, i.fiberPer100g,
      ]);
      const byId = new Map(sourceItems.map(i => [i.id, i]));
      const equivalents = new Map(targetItems.map(i => [signature(i), i.id]));
      const sourceGroups = await tx.select().from(ingredientCategories).where(eq(ingredientCategories.userId, sourceUserId));
      const targetGroups = await tx.select().from(ingredientCategories).where(eq(ingredientCategories.userId, targetUserId));
      const groupIds = new Map(targetGroups.map(c => [c.name.trim().toLowerCase(), c.id]));
      async function resolveIngredient(sourceId: string) {
        const item = byId.get(sourceId);
        if (!item) throw new Error("Ingredient does not belong to user");
        const key = signature(item);
        const existing = equivalents.get(key);
        if (existing) return existing;
        const group = sourceGroups.find(c => c.id === item.categoryId);
        let categoryId: string | null = null;
        if (group) {
          const name = group.name.trim().toLowerCase();
          categoryId = groupIds.get(name) ?? null;
          if (!categoryId) {
            const [created] = await tx.insert(ingredientCategories).values({
              name: group.name, description: group.description, userId: targetUserId,
            }).returning();
            categoryId = created.id;
            groupIds.set(name, created.id);
          }
        }
        const { id, createdAt, currentStock, minimumStock, expiryDate, ...details } = item;
        const [copy] = await tx.insert(ingredients).values({ ...details, categoryId, userId: targetUserId }).returning();
        equivalents.set(key, copy.id);
        return copy.id;
      }

      let imported = 0;
      let skipped = 0;

      for (const sourceRecipe of sourceRecipes) {
        const targetName = sourceRecipe.name;
        const existing = targetByName.get(targetName.toLocaleLowerCase());
        if (existing) {
          targetIds.set(sourceRecipe.id, existing);
          skipped++;
          continue;
        }

        let targetCategoryId: string | null = null;
        if (sourceRecipe.category) {
          targetCategoryId = copiedRecipeCategoryIds.get(sourceRecipe.category.id) ?? null;
          if (!targetCategoryId) {
            const signature = `${sourceRecipe.category.name.toLocaleLowerCase()}\u0000${sourceRecipe.category.description ?? ""}`;
            targetCategoryId = recipeCategoryBySignature.get(signature) ?? null;
            if (!targetCategoryId) {
              const categoryName = uniqueName(sourceRecipe.category.name, recipeCategoryNames);
              const [createdCategory] = await tx.insert(categories).values({
                userId: targetUserId,
                name: categoryName,
                description: sourceRecipe.category.description,
              }).returning();
              targetCategoryId = createdCategory.id;
              recipeCategoryBySignature.set(`${categoryName.toLocaleLowerCase()}\u0000${sourceRecipe.category.description ?? ""}`, createdCategory.id);
              recipeCategoryNames.add(categoryName.toLocaleLowerCase());
            }
            if (!targetCategoryId) throw new Error("Target recipe category could not be resolved");
            copiedRecipeCategoryIds.set(sourceRecipe.category.id, targetCategoryId);
          }
        }

        const [createdRecipe] = await tx.insert(recipes).values({
          userId: targetUserId,
          name: targetName,
          description: sourceRecipe.description,
          categoryId: targetCategoryId,
          instructions: sourceRecipe.instructions ?? [],
          imageUrl: sourceRecipe.imageUrl,
          allergens: sourceRecipe.allergens ?? [],
          isVegan: sourceRecipe.isVegan,
          isGlutenFree: sourceRecipe.isGlutenFree,
          isLactoseFree: sourceRecipe.isLactoseFree,
          isActive: true,
          servings: sourceRecipe.servings,
          totalYieldGrams: sourceRecipe.totalYieldGrams,
        }).returning();

        const copiedRecipeIngredients: (typeof recipeIngredients.$inferInsert)[] = [];
        for (const sourceItem of sourceRecipe.recipeIngredients) {
          copiedRecipeIngredients.push({
            recipeId: createdRecipe.id,
            ingredientId: await resolveIngredient(sourceItem.ingredientId),
            quantity: sourceItem.quantity,
            unit: sourceItem.unit,
            notes: sourceItem.notes,
          });
        }
        if (copiedRecipeIngredients.length) {
          await tx.insert(recipeIngredients).values(copiedRecipeIngredients);
        }
        targetByName.set(targetName.toLocaleLowerCase(), createdRecipe.id);
        targetIds.set(sourceRecipe.id, createdRecipe.id);
        created.add(sourceRecipe.id);
        imported++;
      }

      // Only new parents receive links; never rewrite a skipped target recipe.
      const links: RecipeSubrecipe[] = sourceRecipes.flatMap(r => created.has(r.id) ? r.recipeSubrecipes : []);
      const mapped = links.map(({ parentRecipeId, childRecipeId, quantity, unit }) => {
        const parent = targetIds.get(parentRecipeId);
        const child = targetIds.get(childRecipeId);
        if (!parent || !child) throw new Error("Missing subrecipe in import");
        return { parentRecipeId: parent, childRecipeId: child, quantity, unit };
      });
      // Pre-existing parents cannot reference newly generated IDs.
      for (const link of mapped) {
        if (hasRecipeCycle(link.parentRecipeId, [link.childRecipeId], mapped)) {
          throw new Error("Recipe cycle detected");
        }
      }
      if (mapped.length) await tx.insert(recipeSubrecipes).values(mapped);
      return { imported, skipped, total: sourceRecipes.length };
    });
  }

  async getRecipeIngredients(recipeId: string, userId: string): Promise<(RecipeIngredient & { ingredient: Ingredient })[]> {
    const [recipe] = await db.select({ id: recipes.id }).from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId), eq(recipes.isActive, true)));
    if (!recipe) return [];
    const results = await db.query.recipeIngredients.findMany({
      where: eq(recipeIngredients.recipeId, recipeId),
      with: {
        ingredient: true
      }
    });

    return results;
  }

  async addRecipeIngredient(recipeIngredient: InsertRecipeIngredient, userId: string): Promise<RecipeIngredient> {
    return db.transaction(async tx => {
      const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, recipeIngredient.recipeId), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients).where(and(eq(ingredients.id, recipeIngredient.ingredientId), eq(ingredients.userId, userId)));
      if (!recipe || !ingredient) throw new Error("Recipe does not belong to user or ingredient was not found");
      const [created] = await tx.insert(recipeIngredients).values(recipeIngredient).returning();
      return created;
    });
  }

  async updateRecipeIngredient(id: string, recipeIngredient: Partial<InsertRecipeIngredient>, userId: string): Promise<RecipeIngredient | undefined> {
    return db.transaction(async tx => {
      const [existing] = await tx.select({ id: recipeIngredients.id, recipeId: recipeIngredients.recipeId }).from(recipeIngredients)
        .innerJoin(recipes, eq(recipeIngredients.recipeId, recipes.id)).where(and(eq(recipeIngredients.id, id), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      if (!existing) return undefined;
      const targetRecipeId = recipeIngredient.recipeId ?? existing.recipeId;
      const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, targetRecipeId), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      if (!recipe) throw new Error("Recipe does not belong to user");
      if (recipeIngredient.ingredientId) {
        const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients).where(and(eq(ingredients.id, recipeIngredient.ingredientId), eq(ingredients.userId, userId)));
        if (!ingredient) throw new Error("Ingredient does not belong to user");
      }
      const [updated] = await tx.update(recipeIngredients).set(recipeIngredient).where(eq(recipeIngredients.id, id)).returning();
      return updated || undefined;
    });
  }

  async deleteRecipeIngredient(id: string, userId: string): Promise<boolean> {
    const result = await db.delete(recipeIngredients).where(and(eq(recipeIngredients.id, id), sql`EXISTS (SELECT 1 FROM recipes WHERE recipes.id = ${recipeIngredients.recipeId} AND recipes.user_id = ${userId} AND recipes.is_active)`));
    return (result.rowCount ?? 0) > 0;
  }

  async replaceRecipeIngredients(recipeId: string, ingredientsList: InsertRecipeIngredient[], userId: string): Promise<RecipeIngredient[]> {
    return await db.transaction(async (tx) => {
      const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId), eq(recipes.isActive, true)));
      if (!recipe) throw new Error("Recipe does not belong to user");
      for (const item of ingredientsList) {
        const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients).where(and(eq(ingredients.id, item.ingredientId), eq(ingredients.userId, userId)));
        if (!ingredient) throw new Error("Ingredient does not belong to user");
      }
      await tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
      
      if (ingredientsList.length === 0) {
        return [];
      }
      
      const newRecipeIngredients = await tx.insert(recipeIngredients)
        .values(ingredientsList.map(ingredient => ({
          ...ingredient,
          recipeId
        })))
        .returning();
      
      return newRecipeIngredients;
    });
  }

  async getLowStockIngredients(userId: string): Promise<IngredientWithStock[]> {
    const results = await db.query.ingredients.findMany({
      where: eq(ingredients.userId, userId),
      with: { category: true },
      orderBy: asc(ingredients.name)
    });
    
    return results
      .map(ingredient => ({
        ...this.normalizeIngredient(ingredient),
        stockStatus: this.determineStockStatus(ingredient)
      }))
      .filter(ingredient => ingredient.stockStatus === "low" || ingredient.stockStatus === "expired");
  }

  async getInventoryLogs(userId: string, ingredientId?: string): Promise<(InventoryLog & { ingredient: Ingredient })[]> {
    let whereCondition: any = eq(inventoryLogs.userId, userId);
    if (ingredientId) {
      whereCondition = and(eq(inventoryLogs.userId, userId), eq(inventoryLogs.ingredientId, ingredientId));
    }

    const results = await db.query.inventoryLogs.findMany({
      where: whereCondition,
      with: {
        ingredient: true
      },
      orderBy: desc(inventoryLogs.createdAt)
    });

    return results;
  }

  async addInventoryLog(log: InsertInventoryLog, userId: string): Promise<InventoryLog> {
    const ingredient = await this.getIngredient(log.ingredientId, userId);
    if (!ingredient) throw new Error("Ingredient does not belong to user");
    const [newLog] = await db.insert(inventoryLogs).values({ ...log, userId }).returning();
    return newLog;
  }

  async getProductionPlans(userId: string, includeArchived: boolean = false): Promise<ProductionPlanWithDetails[]> {
    return this.loadProductionPlans(and(
      eq(productionPlans.userId, userId),
      includeArchived ? undefined : eq(productionPlans.archived, false),
    ));
  }

  async getArchivedProductionPlans(userId: string): Promise<ProductionPlanWithDetails[]> {
    return this.loadProductionPlans(and(eq(productionPlans.userId, userId), eq(productionPlans.archived, true)));
  }

  async getProductionPlan(id: string, userId: string): Promise<ProductionPlanWithDetails | undefined> {
    const [plan] = await this.loadProductionPlans(and(eq(productionPlans.id, id), eq(productionPlans.userId, userId)));
    return plan;
  }

  /**
   * Recipes are loaded in a second query on purpose: nesting sub-recipes under
   * plans makes Drizzle generate table aliases longer than PostgreSQL's 63
   * characters, which get truncated, collide, and fail the whole query.
   */
  private async loadProductionPlans(where: SQL | undefined): Promise<ProductionPlanWithDetails[]> {
    const plans = await db.query.productionPlans.findMany({
      where,
      with: { productionPlanRecipes: true },
      orderBy: desc(productionPlans.createdAt),
    });
    const recipeIds = Array.from(new Set(plans.flatMap(plan => plan.productionPlanRecipes.map(pr => pr.recipeId))));
    if (recipeIds.length === 0) return plans.map(plan => ({ ...plan, productionPlanRecipes: [] }));

    const planRecipes = await db.query.recipes.findMany({
      where: inArray(recipes.id, recipeIds),
      with: {
        category: true,
        recipeIngredients: { with: { ingredient: true } },
        recipeSubrecipes: {
          with: { childRecipe: { with: { recipeIngredients: { with: { ingredient: true } } } } },
        },
      },
    });
    const recipesById = new Map(planRecipes.map(recipe => [recipe.id, this.normalizeRecipeWithDetails(recipe)]));

    return plans.map(plan => ({
      ...plan,
      productionPlanRecipes: plan.productionPlanRecipes.map(pr => ({
        ...this.normalizePlanRecipe(pr),
        recipe: recipesById.get(pr.recipeId)!,
      })),
    }));
  }

  async createProductionPlan(plan: InsertProductionPlan, userId: string): Promise<ProductionPlan> {
    const [newPlan] = await db.insert(productionPlans).values({ ...plan, userId }).returning();
    return newPlan;
  }

  async updateProductionPlan(id: string, plan: Partial<InsertProductionPlan>, userId: string): Promise<ProductionPlan | undefined> {
    const updateData: Partial<typeof productionPlans.$inferInsert> = { 
      ...plan, 
      updatedAt: new Date() 
    };
    const [updated] = await db.update(productionPlans).set(updateData).where(and(eq(productionPlans.id, id), eq(productionPlans.userId, userId))).returning();
    return updated || undefined;
  }

  async archiveProductionPlan(id: string, userId: string): Promise<ProductionPlan | undefined> {
    const [updated] = await db.update(productionPlans)
      .set({ archived: true, updatedAt: new Date() })
      .where(and(eq(productionPlans.id, id), eq(productionPlans.userId, userId)))
      .returning();
    return updated || undefined;
  }

  async unarchiveProductionPlan(id: string, userId: string): Promise<ProductionPlan | undefined> {
    const [updated] = await db.update(productionPlans)
      .set({ archived: false, updatedAt: new Date() })
      .where(and(eq(productionPlans.id, id), eq(productionPlans.userId, userId)))
      .returning();
    return updated || undefined;
  }

  async deleteProductionPlan(id: string, userId: string): Promise<boolean> {
    const result = await db.delete(productionPlans).where(and(eq(productionPlans.id, id), eq(productionPlans.userId, userId)));
    return (result.rowCount ?? 0) > 0;
  }

  async addProductionPlanRecipe(planRecipe: InsertProductionPlanRecipe, userId: string): Promise<ProductionPlanRecipe> {
    return db.transaction(async tx => {
    const [plan] = await tx.select({ id: productionPlans.id }).from(productionPlans).where(and(eq(productionPlans.id, planRecipe.planId), eq(productionPlans.userId, userId)));
    const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, planRecipe.recipeId), eq(recipes.userId, userId), eq(recipes.isActive, true))).for("share");
    if (!plan || !recipe) throw new Error("Plan or recipe does not belong to user");
    const [newPlanRecipe] = await tx.insert(productionPlanRecipes).values({
      ...planRecipe,
      completedIngredients: planRecipe.completedIngredients ?? [],
      completedInstructions: planRecipe.completedInstructions ?? []
    }).returning();
    return newPlanRecipe;
    });
  }

  async updateProductionPlanRecipe(id: string, planRecipe: Partial<InsertProductionPlanRecipe>, userId: string): Promise<ProductionPlanRecipe | undefined> {
    const updateData: Partial<typeof productionPlanRecipes.$inferInsert> = { ...planRecipe };
    if (planRecipe.completedIngredients !== undefined) updateData.completedIngredients = planRecipe.completedIngredients;
    if (planRecipe.completedInstructions !== undefined) updateData.completedInstructions = planRecipe.completedInstructions;
    return db.transaction(async tx => {
      const [existing] = await tx.select({ id: productionPlanRecipes.id, planId: productionPlanRecipes.planId }).from(productionPlanRecipes).innerJoin(productionPlans, eq(productionPlanRecipes.planId, productionPlans.id)).where(and(eq(productionPlanRecipes.id, id), eq(productionPlans.userId, userId)));
      if (!existing) return undefined;
      const targetPlan = planRecipe.planId ?? existing.planId;
      const [plan] = await tx.select({ id: productionPlans.id }).from(productionPlans).where(and(eq(productionPlans.id, targetPlan), eq(productionPlans.userId, userId)));
      if (!plan) throw new Error("Plan does not belong to user");
      if (planRecipe.recipeId) { const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, planRecipe.recipeId), eq(recipes.userId, userId), eq(recipes.isActive, true))).for("share"); if (!recipe) throw new Error("Recipe does not belong to user"); }
      const [updated] = await tx.update(productionPlanRecipes).set(updateData).where(eq(productionPlanRecipes.id, id)).returning();
      return updated || undefined;
    });
  }

  async deleteProductionPlanRecipe(id: string, userId: string): Promise<boolean> {
    const result = await db.delete(productionPlanRecipes).where(and(eq(productionPlanRecipes.id, id), sql`EXISTS (SELECT 1 FROM production_plans WHERE production_plans.id = ${productionPlanRecipes.planId} AND production_plans.user_id = ${userId})`));
    return (result.rowCount ?? 0) > 0;
  }

  async getStats(userId: string): Promise<{
    totalRecipes: number;
    activeIngredients: number;
    lowStockItems: number;
    totalCategories: number;
  }> {
    const [recipesCount] = await db.select({ count: sql<number>`count(*)` })
      .from(recipes)
      .where(and(eq(recipes.isActive, true), eq(recipes.userId, userId)));
    const [ingredientsCount] = await db.select({ count: sql<number>`count(*)` })
      .from(ingredients).where(eq(ingredients.userId, userId));
    const [categoriesCount] = await db.select({ count: sql<number>`count(*)` })
      .from(categories)
      .where(eq(categories.userId, userId));
    
    const lowStockIngredients = await this.getLowStockIngredients(userId);

    return {
      totalRecipes: Number(recipesCount?.count || 0),
      activeIngredients: Number(ingredientsCount?.count || 0),
      lowStockItems: lowStockIngredients.length,
      totalCategories: Number(categoriesCount?.count || 0)
    };
  }
}

export const storage = new DatabaseStorage();
