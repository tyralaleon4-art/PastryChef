import { starterCategories, starterIngredients } from './starter-catalog';
import { sql } from 'drizzle-orm';
import type { PoolClient } from 'pg';
import type { db } from './db';

// Snapshot only catalog data. Never give another user stock, expiry dates or account identifiers.
const fields = `name, unit, cost_per_unit, supplier, allergens, is_vegan, is_gluten_free,
  is_lactose_free, density_g_per_ml, weight_per_piece_g, calories_per_100g,
  protein_per_100g, fat_per_100g, carbs_per_100g, fiber_per_100g`;
const selected = fields.split(',').map(field => `i.${field.trim()}`).join(', ');

// The legacy snapshot is a migration marker only: it can contain private prices and suppliers.
// Called within the transaction creating the account, never on login or when a list is empty.
export async function seedCatalog(tx: Pick<typeof db, 'execute'>, userId: string) {
  await tx.execute(sql`
    WITH category_map AS MATERIALIZED (
      SELECT c.id AS source, gen_random_uuid()::varchar AS target, c.name, c.description
      FROM jsonb_populate_recordset(null::ingredient_categories, ${JSON.stringify(starterCategories)}::jsonb) c
    ), added AS (
      INSERT INTO ingredient_categories(id, user_id, name, description)
      SELECT target, ${userId}, name, description FROM category_map RETURNING id
    )
    INSERT INTO ingredients(user_id, category_id, ${sql.raw(fields)})
    SELECT ${userId}, a.id, ${sql.raw(selected)}
    FROM jsonb_populate_recordset(null::ingredients, ${JSON.stringify(starterIngredients)}::jsonb) i
    JOIN category_map m ON m.source = i.category_id
    JOIN added a ON a.id = m.target`);
}

// One transaction for the initial split. The snapshot is also the durable migration marker.
export async function splitCatalog(client: Pick<PoolClient, 'query'>) {
  await client.query('BEGIN');
  try {
    await client.query(`SELECT pg_advisory_xact_lock(3784163)`);
    if (!(await client.query('SELECT id FROM catalog_starter WHERE id = 1')).rowCount) {
      await client.query(`LOCK TABLE users, ingredient_categories, ingredients, recipes, recipe_ingredients, inventory_logs IN SHARE ROW EXCLUSIVE MODE`);
      await client.query(`
        -- Older installations may still have global uniqueness on category names.
        ALTER TABLE ingredient_categories DROP CONSTRAINT IF EXISTS ingredient_categories_name_unique;
        INSERT INTO catalog_starter VALUES (1,
          (SELECT coalesce(jsonb_agg(c),'[]') FROM (SELECT id,name,description FROM ingredient_categories) c),
          (SELECT coalesce(jsonb_agg(item),'[]') FROM (SELECT i.id,i.category_id,${selected} FROM ingredients i) item));

        CREATE TEMP TABLE category_map ON COMMIT DROP AS
          SELECT u.id AS owner_id, c.id AS source,
            CASE WHEN u.id=c.user_id THEN c.id ELSE gen_random_uuid()::varchar END AS target
          FROM users u CROSS JOIN ingredient_categories c;
        CREATE UNIQUE INDEX ON category_map(owner_id,source);
        CREATE TEMP TABLE item_map ON COMMIT DROP AS
          SELECT u.id AS owner_id, i.id AS source, i.category_id,
            CASE WHEN u.id=i.user_id THEN i.id ELSE gen_random_uuid()::varchar END AS target
          FROM users u CROSS JOIN ingredients i;
        CREATE UNIQUE INDEX ON item_map(owner_id,source);

        INSERT INTO ingredient_categories(id,user_id,name,description,created_at)
          SELECT m.target,m.owner_id,c.name,c.description,c.created_at
          FROM category_map m JOIN ingredient_categories c ON c.id=m.source WHERE m.source<>m.target;
        INSERT INTO ingredients(id,user_id,category_id,created_at,${fields})
          SELECT m.target,m.owner_id,c.target,i.created_at,${selected}
          FROM item_map m JOIN ingredients i ON i.id=m.source
          LEFT JOIN category_map c ON c.owner_id=m.owner_id AND c.source=m.category_id
          WHERE m.source<>m.target;
        UPDATE ingredients i SET category_id=c.target FROM category_map c
          WHERE c.owner_id=i.user_id AND c.source=i.category_id AND c.source<>c.target;
        UPDATE recipe_ingredients ri SET ingredient_id=m.target FROM recipes r, item_map m
          WHERE ri.recipe_id=r.id AND r.user_id=m.owner_id AND ri.ingredient_id=m.source AND m.source<>m.target;
        UPDATE inventory_logs l SET ingredient_id=m.target FROM item_map m
          WHERE l.user_id=m.owner_id AND l.ingredient_id=m.source AND m.source<>m.target;
      `);
      const invalid = await client.query(`
        SELECT 1 FROM recipe_ingredients ri JOIN recipes r ON r.id=ri.recipe_id JOIN ingredients i ON i.id=ri.ingredient_id
          WHERE i.user_id IS DISTINCT FROM r.user_id
        UNION ALL SELECT 1 FROM inventory_logs l JOIN ingredients i ON i.id=l.ingredient_id WHERE i.user_id IS DISTINCT FROM l.user_id
        UNION ALL SELECT 1 FROM ingredients i JOIN ingredient_categories c ON c.id=i.category_id
          WHERE i.user_id IS NOT NULL AND i.user_id IS DISTINCT FROM c.user_id LIMIT 1`);
      if (invalid.rowCount) throw new Error('Catalog ownership check failed');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
