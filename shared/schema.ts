import { maxPortions } from "./portions";
import { subscriptionStatuses } from "./subscription";
import { sql, relations } from "drizzle-orm";
import { pgTable, primaryKey, text, varchar, integer, decimal, timestamp, json, jsonb, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  role: text("role").notNull().default("user"), // "user" | "admin"
  displayName: text("display_name"),
  email: text("email"),
  // Holds the confirmed address, so any later email change is unconfirmed again.
  verifiedEmail: text("verified_email"),
  termsVersion: text("terms_version"),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  subscriptionStatus: text("subscription_status", { enum: subscriptionStatuses }).notNull().default("active"),
  subscriptionExpiresAt: timestamp("subscription_expires_at"),
  accessKind:text('access_kind',{enum:['standard','paid','vip']}).notNull().default('standard'),
  lastLoginAt:timestamp('last_login_at',{withTimezone:true}),
  trialStartedAt:timestamp('trial_started_at',{withTimezone:true}),
  convertedAt:timestamp('converted_at',{withTimezone:true}),
  billingCustomerId: text("billing_customer_id"),
  language: text("language", { enum: ["pl", "en"] }).notNull().default("pl"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Managed by connect-pg-simple. Keeping this table in the Drizzle schema
// prevents schema syncs from treating the session store as an unknown table.
export const sessions = pgTable("session", {
  sid: varchar("sid", { length: 255 }).primaryKey(),
  sess: json("sess").notNull(),
  expire: timestamp("expire").notNull(),
});

export const categories = pgTable("categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const starterKit=pgTable('starter_kit',{
  id:integer('id').primaryKey(),version:integer('version').notNull(),document:jsonb('document').notNull(),
});
export const starterCopies=pgTable('starter_copies',{
  userId:varchar('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
  source:text('source').notNull(),localId:varchar('local_id').notNull(),
},t=>[primaryKey({columns:[t.userId,t.source]})]);

export const catalogStarter = pgTable("catalog_starter", {
  id: integer("id").primaryKey(),
  categories: jsonb("categories").notNull(),
  ingredients: jsonb("ingredients").notNull(),
});

export const ingredientCategories = pgTable("ingredient_categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
}, table => [index("idx_ingredient_categories_owner").on(table.userId)]);

export const ingredients = pgTable("ingredients", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  categoryId: varchar("category_id").references(() => ingredientCategories.id),
  unit: text("unit").notNull(), // g, ml, cups, etc.
  costPerUnit: decimal("cost_per_unit", { precision: 10, scale: 4 }).notNull(),
  supplier: text("supplier"),
  currentStock: decimal("current_stock", { precision: 10, scale: 3 }).default("0"),
  minimumStock: decimal("minimum_stock", { precision: 10, scale: 3 }).default("0"),
  allergens: json("allergens").$type<string[]>().default([]), // gluten, dairy, nuts, eggs, etc.
  isVegan: boolean("is_vegan").default(false),
  isGlutenFree: boolean("is_gluten_free").default(false),
  isLactoseFree: boolean("is_lactose_free").default(false),
  // Recipe scaling metadata
  densityGPerMl: decimal("density_g_per_ml", { precision: 6, scale: 3 }), // For ml/l conversions (optional)
  weightPerPieceG: decimal("weight_per_piece_g", { precision: 10, scale: 3 }), // For pcs conversions (optional)
  // Nutritional values per 100g
  caloriesPer100g: decimal("calories_per_100g", { precision: 10, scale: 2 }),
  proteinPer100g: decimal("protein_per_100g", { precision: 10, scale: 2 }),
  fatPer100g: decimal("fat_per_100g", { precision: 10, scale: 2 }),
  carbsPer100g: decimal("carbs_per_100g", { precision: 10, scale: 2 }),
  fiberPer100g: decimal("fiber_per_100g", { precision: 10, scale: 2 }),
  expiryDate: timestamp("expiry_date"),
  createdAt: timestamp("created_at").defaultNow(),
}, table => [index("idx_ingredients_owner").on(table.userId)]);

export const recipes = pgTable("recipes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  categoryId: varchar("category_id").references(() => categories.id),
  instructions: json("instructions").$type<string[]>().default([]),
  imageUrl: text("image_url"),
  allergens: json("allergens").$type<string[]>().default([]), // automatically populated from ingredients
  isVegan: boolean("is_vegan").default(false),
  isGlutenFree: boolean("is_gluten_free").default(false),
  isLactoseFree: boolean("is_lactose_free").default(false),
  deletedAt: timestamp("deleted_at", {withTimezone:true}),
  publicShareToken: text("public_share_token"),
  isActive: boolean("is_active").default(true),
  // Recipe scaling metadata
  servings: integer("servings"),
  totalYieldGrams: decimal("total_yield_grams", { precision: 10, scale: 2 }), // Fallback for scaling when ingredient metadata is missing (optional)
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_recipes_public_share_token").on(table.publicShareToken),
  index("idx_recipes_user_id").on(table.userId),
  index("idx_recipes_category_id").on(table.categoryId),
]);

export const recipeDrafts = pgTable("recipe_drafts", {
  userId: varchar("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  draftKey: text("draft_key").notNull(),
  content: jsonb("content").notNull(),
  updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table=>[primaryKey({columns:[table.userId, table.draftKey]})]);

export const recipeIngredients = pgTable("recipe_ingredients", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recipeId: varchar("recipe_id").references(() => recipes.id, { onDelete: "cascade" }).notNull(),
  ingredientId: varchar("ingredient_id").references(() => ingredients.id).notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  unit: text("unit").notNull(),
  notes: text("notes"),
}, (table) => [
  index("idx_recipe_ingredients_recipe_id").on(table.recipeId),
  index("idx_recipe_ingredients_ingredient_id").on(table.ingredientId),
]);

export const recipeSubrecipes = pgTable("recipe_subrecipes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentRecipeId: varchar("parent_recipe_id").references(() => recipes.id, { onDelete: "cascade" }).notNull(),
  childRecipeId: varchar("child_recipe_id").references(() => recipes.id, { onDelete: "cascade" }).notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  unit: text("unit").notNull().default("g"),
}, (table) => [
  index("idx_recipe_subrecipes_parent_id").on(table.parentRecipeId),
  index("idx_recipe_subrecipes_child_id").on(table.childRecipeId),
]);

export const inventoryLogs = pgTable("inventory_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  ingredientId: varchar("ingredient_id").references(() => ingredients.id).notNull(),
  type: text("type").notNull(), // restock, usage, adjustment, expired
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_inventory_logs_user_id").on(table.userId),
  index("idx_inventory_logs_ingredient_id").on(table.ingredientId),
]);

export const productionPlans = pgTable("production_plans", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("active"), // active, completed, cancelled
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_production_plans_user_id").on(table.userId),
]);

export const productionPlanRecipes = pgTable("production_plan_recipes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  planId: varchar("plan_id").references(() => productionPlans.id, { onDelete: "cascade" }).notNull(),
  recipeId: varchar("recipe_id").references(() => recipes.id).notNull(),
  targetWeight: decimal("target_weight", { precision: 10, scale: 2 }).notNull(),
  targetUnit: text("target_unit").notNull().default("g"), // g, kg
  completed: boolean("completed").default(false),
  completedIngredients: json("completed_ingredients").$type<string[]>().default([]), // array of ingredient IDs that are completed
  completedInstructions: json("completed_instructions").$type<number[]>().default([]), // array of instruction indices that are completed
}, (table) => [
  index("idx_production_plan_recipes_plan_id").on(table.planId),
  index("idx_production_plan_recipes_recipe_id").on(table.recipeId),
]);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  categories: many(categories),
  ingredientCategories: many(ingredientCategories),
  ingredients: many(ingredients),
  recipes: many(recipes),
  inventoryLogs: many(inventoryLogs),
  productionPlans: many(productionPlans),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(users, { fields: [categories.userId], references: [users.id] }),
  recipes: many(recipes),
}));

export const ingredientCategoriesRelations = relations(ingredientCategories, ({ one, many }) => ({
  user: one(users, { fields: [ingredientCategories.userId], references: [users.id] }),
  ingredients: many(ingredients),
}));

export const ingredientsRelations = relations(ingredients, ({ one, many }) => ({
  user: one(users, { fields: [ingredients.userId], references: [users.id] }),
  category: one(ingredientCategories, {
    fields: [ingredients.categoryId],
    references: [ingredientCategories.id],
  }),
  recipeIngredients: many(recipeIngredients),
  inventoryLogs: many(inventoryLogs),
}));

export const recipesRelations = relations(recipes, ({ one, many }) => ({
  user: one(users, { fields: [recipes.userId], references: [users.id] }),
  category: one(categories, {
    fields: [recipes.categoryId],
    references: [categories.id],
  }),
  recipeIngredients: many(recipeIngredients),
  recipeSubrecipes: many(recipeSubrecipes, { relationName: "parentRecipe" }),
  usedInRecipes: many(recipeSubrecipes, { relationName: "childRecipe" }),
}));

export const recipeSubrecipesRelations = relations(recipeSubrecipes, ({ one }) => ({
  parentRecipe: one(recipes, {
    fields: [recipeSubrecipes.parentRecipeId],
    references: [recipes.id],
    relationName: "parentRecipe",
  }),
  childRecipe: one(recipes, {
    fields: [recipeSubrecipes.childRecipeId],
    references: [recipes.id],
    relationName: "childRecipe",
  }),
}));

export const recipeIngredientsRelations = relations(recipeIngredients, ({ one }) => ({
  recipe: one(recipes, {
    fields: [recipeIngredients.recipeId],
    references: [recipes.id],
  }),
  ingredient: one(ingredients, {
    fields: [recipeIngredients.ingredientId],
    references: [ingredients.id],
  }),
}));

export const inventoryLogsRelations = relations(inventoryLogs, ({ one }) => ({
  user: one(users, { fields: [inventoryLogs.userId], references: [users.id] }),
  ingredient: one(ingredients, {
    fields: [inventoryLogs.ingredientId],
    references: [ingredients.id],
  }),
}));

export const productionPlansRelations = relations(productionPlans, ({ one, many }) => ({
  user: one(users, { fields: [productionPlans.userId], references: [users.id] }),
  productionPlanRecipes: many(productionPlanRecipes),
}));

export const productionPlanRecipesRelations = relations(productionPlanRecipes, ({ one }) => ({
  plan: one(productionPlans, {
    fields: [productionPlanRecipes.planId],
    references: [productionPlans.id],
  }),
  recipe: one(recipes, {
    fields: [productionPlanRecipes.recipeId],
    references: [recipes.id],
  }),
}));

export const conversations = pgTable("conversations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_conversations_user_id").on(table.userId),
]);

export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id").references(() => conversations.id, { onDelete: "cascade" }).notNull(),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const conversationsRelations = relations(conversations, ({ many }) => ({
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
  role: true,
  displayName: true,
  email: true,
  accessKind:true,
  subscriptionStatus: true,
  subscriptionExpiresAt: true,
  language: true,
});

export const insertCategorySchema = createInsertSchema(categories).omit({
  id: true,
  createdAt: true,
  userId: true,
});

export const insertIngredientCategorySchema = createInsertSchema(ingredientCategories).omit({
  id: true,
  createdAt: true,
  userId: true,
});

export const insertIngredientSchema = createInsertSchema(ingredients, {
  allergens: z.array(z.string()).default([])
}).omit({
  id: true,
  createdAt: true,
  userId: true,
});

export const insertRecipeSchema = createInsertSchema(recipes, {
  servings: z.number().int().positive().max(maxPortions).nullable().optional(),
  instructions: z.array(z.string()).default([]),
  allergens: z.array(z.string()).default([])
}).omit({
  id: true,
  createdAt: true,
  publicShareToken: true,
  deletedAt: true,
  updatedAt: true,
  userId: true,
});

export const insertRecipeIngredientSchema = createInsertSchema(recipeIngredients).omit({
  id: true,
});

export const insertRecipeSubrecipeSchema = createInsertSchema(recipeSubrecipes).omit({
  id: true,
});

export const insertInventoryLogSchema = createInsertSchema(inventoryLogs).omit({
  id: true,
  createdAt: true,
  userId: true,
});

export const insertProductionPlanSchema = createInsertSchema(productionPlans).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  userId: true,
});

export const insertProductionPlanRecipeSchema = createInsertSchema(productionPlanRecipes, {
  completedIngredients: z.array(z.string()).default([]),
  completedInstructions: z.array(z.number()).default([])
}).omit({
  id: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type Category = typeof categories.$inferSelect;
export type InsertCategory = z.infer<typeof insertCategorySchema>;

export type IngredientCategory = typeof ingredientCategories.$inferSelect;
export type InsertIngredientCategory = z.infer<typeof insertIngredientCategorySchema>;

export type Ingredient = typeof ingredients.$inferSelect;
export type InsertIngredient = z.infer<typeof insertIngredientSchema>;

export type Recipe = Omit<typeof recipes.$inferSelect, "publicShareToken"> & { isShared?: boolean };
export type InsertRecipe = z.infer<typeof insertRecipeSchema>;

export type RecipeIngredient = typeof recipeIngredients.$inferSelect;
export type InsertRecipeIngredient = z.infer<typeof insertRecipeIngredientSchema>;

export type RecipeSubrecipe = typeof recipeSubrecipes.$inferSelect;
export type InsertRecipeSubrecipe = z.infer<typeof insertRecipeSubrecipeSchema>;

export type RecipeSubrecipeWithChild = RecipeSubrecipe & {
  childRecipe: Recipe & {
    recipeIngredients: (RecipeIngredient & { ingredient: Ingredient })[];
  };
};

export type InventoryLog = typeof inventoryLogs.$inferSelect;
export type InsertInventoryLog = z.infer<typeof insertInventoryLogSchema>;

export type ProductionPlan = typeof productionPlans.$inferSelect;
export type InsertProductionPlan = z.infer<typeof insertProductionPlanSchema>;

export type ProductionPlanRecipe = typeof productionPlanRecipes.$inferSelect;
export type InsertProductionPlanRecipe = z.infer<typeof insertProductionPlanRecipeSchema>;

export const insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
});

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;

export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

// Complex types for API responses
export type RecipeWithDetails = Recipe & {
  starterGift?:boolean;
  category: Category | null;
  recipeIngredients: (RecipeIngredient & { ingredient: Ingredient })[];
  recipeSubrecipes?: RecipeSubrecipeWithChild[];
  calories?: number | null;
  protein?: number | null;
  fat?: number | null;
  carbs?: number | null;
};

export type IngredientWithStock = Ingredient & {
  category: IngredientCategory | null;
  stockStatus: "low" | "normal" | "expired";
};

export type ProductionPlanWithDetails = ProductionPlan & {
  productionPlanRecipes: (ProductionPlanRecipe & { 
    recipe: RecipeWithDetails;
  })[];
};

export const subscriptionRequests = pgTable('subscription_requests', {
  userId: varchar('user_id').primaryKey().references(()=>users.id,{onDelete:'cascade'}),
  requestId: varchar('request_id').notNull().default(sql`gen_random_uuid()`),
  message: text('message').notNull(),
  reply: text('reply'),
  createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
});

// Idempotency only. No invoice images, extracted text or supplier data.
export const invoiceCommits = pgTable('invoice_commits', {
 userId:varchar('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 requestId:varchar('request_id').notNull(),fingerprint:text('fingerprint').notNull(),
}, t=>[primaryKey({columns:[t.userId,t.requestId]})]);

export const aiLimits=pgTable('ai_limits',{
 userId:varchar('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 plan:text('plan').notNull(),limits:jsonb('limits').notNull(),
},t=>[primaryKey({columns:[t.userId,t.plan]})]);
export const aiEvents=pgTable('ai_events',{
 id:varchar('id').primaryKey(),userId:varchar('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 requestKey:text('request_key'),period:text('period').notNull(),kind:text('kind').notNull(),fingerprint:text('fingerprint').notNull(),status:text('status').notNull(),
 started:timestamp('started',{withTimezone:true}).notNull().defaultNow(),
 model:text('model'),input:integer('input'),cached:integer('cached'),output:integer('output'),usd:decimal('usd',{precision:16,scale:9}),
},t=>[index('ai_usage_owner').on(t.userId,t.period,t.kind),index('ai_retry').on(t.userId,t.kind,t.fingerprint)]);

export const accessHistory=pgTable('access_history',{
 id:varchar('id').primaryKey().default(sql`gen_random_uuid()`),actor:text('actor').notNull(),target:text('target').notNull(),
 before:jsonb('prior'),after:jsonb('result'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
});
export const notices=pgTable('notices',{
 id:varchar('id').primaryKey().default(sql`gen_random_uuid()`),actor:text('actor').notNull(),body:text('body').notNull(),expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
});

export const studios=pgTable('studios',{
 userId:varchar('user_id').primaryKey().references(()=>users.id,{onDelete:'cascade'}),
 settings:jsonb('settings').$type<import('./studio').Studio>().notNull(),
});

export const setupFlags=pgTable('setup_flags',{
 userId:varchar('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 flag:text('flag').notNull(),
},t=>[primaryKey({columns:[t.userId,t.flag]})]);

export const passwordResets=pgTable('password_resets',{
 tokenHash:text('token_hash').primaryKey(),
 userId:varchar('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 fingerprint:text('fingerprint').notNull(),
 expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
});
// One row per automatic message already sent, so restarts never send it twice.
export const mailLog=pgTable('mail_log',{key:text('key').primaryKey()});
