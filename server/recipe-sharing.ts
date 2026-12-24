import { randomBytes } from 'node:crypto';
import type { Express } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { recipes } from '@shared/schema';
import { publicRecipe, type PublicRecipeRow } from '@shared/public-recipe';
import { requireAuth } from './auth';
import { db } from './db';

export function registerRecipeSharing(app: Express, database = db) {
  const owned = (id: string, owner: string) => and(eq(recipes.id, id), eq(recipes.userId, owner));
  app.post('/api/recipes/:id/share', requireAuth, async (req, res) => {
    try {
      // Atomic even when two devices request the first link simultaneously.
      const [link] = await database.update(recipes).set({
        publicShareToken: sql`coalesce(${recipes.publicShareToken}, ${randomBytes(32).toString('hex')})`,
      }).where(and(owned(req.params.id, req.session.userId!), eq(recipes.isActive, true)))
        .returning({ token: recipes.publicShareToken });
      if (!link) return res.sendStatus(404);
      res.json({ token: link.token });
    } catch { res.sendStatus(500); }
  });

  app.delete('/api/recipes/:id/share', requireAuth, async (req, res) => {
    try {
      const [row] = await database.update(recipes).set({ publicShareToken: null })
        .where(owned(req.params.id, req.session.userId!)).returning({ id: recipes.id });
      res.sendStatus(row ? 204 : 404);
    } catch { res.sendStatus(500); }
  });

  app.get('/api/public/recipes/:token', async (req, res) => {
    const { token } = req.params;
    if (!/^[a-f0-9]{64}$/.test(token)) return res.sendStatus(404);
    try {
      // UNION visits each part once even for cycles. Read the entire card in one snapshot.
      const result = await database.execute(sql`
        WITH RECURSIVE parts(id, owner, product) AS (
          SELECT id, user_id, name FROM recipes WHERE public_share_token = ${token} AND is_active
          UNION
          SELECT child.id, p.owner, p.product FROM parts p
          JOIN recipe_subrecipes s ON s.parent_recipe_id = p.id
          JOIN recipes child ON child.id = s.child_recipe_id AND child.user_id = p.owner AND child.is_active
        )
        SELECT p.product,
          json_build_object('allergens', r.allergens, 'vegan', r.is_vegan,
            'glutenFree', r.is_gluten_free, 'lactoseFree', r.is_lactose_free) AS part,
          CASE WHEN i.id IS NOT NULL THEN json_build_object('name', i.name, 'allergens', i.allergens,
            'vegan', i.is_vegan, 'glutenFree', i.is_gluten_free, 'lactoseFree', i.is_lactose_free) END AS ingredient,
          (ri.ingredient_id IS NOT NULL AND i.id IS NULL) OR EXISTS (SELECT 1 FROM recipe_subrecipes s LEFT JOIN parts child ON child.id = s.child_recipe_id
            WHERE s.parent_recipe_id = p.id AND child.id IS NULL) AS incomplete
        FROM parts p JOIN recipes r ON r.id = p.id
        LEFT JOIN recipe_ingredients ri ON ri.recipe_id = r.id
        LEFT JOIN ingredients i ON i.id = ri.ingredient_id AND i.user_id = p.owner`);
      const card = publicRecipe(result.rows as unknown as PublicRecipeRow[]);
      if (!card) return res.sendStatus(404);
      res.json(card);
    } catch { res.sendStatus(500); }
  });
}
