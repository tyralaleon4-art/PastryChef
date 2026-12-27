import { starterCategories, starterIngredients } from './starter-catalog';
import { normalizeIngredientText } from '@shared/ingredient-similarity';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '@shared/schema';
import { db, pool } from './db';
import { splitCatalog } from './catalog';
import { storage } from './storage';

test('private catalogs: existing data, independent edits, fresh accounts and imports', async t => {
  const client = await pool.connect();
  try {
    const q = client.query.bind(client);
    for (const table of ['starter_kit','starter_copies','users','ingredients','ingredient_categories','recipes','recipe_ingredients','inventory_logs','recipe_subrecipes','categories']) {
      await q(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL)`);
    }
    await q(`CREATE TEMP TABLE catalog_starter(id integer PRIMARY KEY, categories jsonb, ingredients jsonb);
      SET search_path TO pg_temp;
      INSERT INTO users(id,username,password) VALUES ('a','a','-'), ('b','b','-');
      INSERT INTO ingredient_categories(id,name,user_id) VALUES ('cat','Fruit','b');
      INSERT INTO ingredients(id,name,category_id,user_id,unit,cost_per_unit,current_stock) VALUES
        ('m','Mango','cat','a','g',23,11), ('s','Sugar',null,null,'g',7,0);
      INSERT INTO recipes(id,name,user_id) VALUES ('ra','Tart','a'),('rb','Pie','b');
      INSERT INTO recipe_ingredients(id,recipe_id,ingredient_id,quantity,unit) VALUES
        ('row1','ra','m',23.456,'g'),('row2','rb','m',44,'g');
      INSERT INTO inventory_logs(user_id,ingredient_id,type,quantity) VALUES ('b','m','usage',44)`);
    await splitCatalog(client);
    const local = drizzle({client, schema});
    for (const method of ['transaction','select','insert','delete','update'] as const) {
      t.mock.method(db,method,local[method].bind(local));
    }
    t.mock.method(db.query.ingredients,'findMany',local.query.ingredients.findMany.bind(local.query.ingredients));
    const a = await storage.getIngredients('a');
    const b = await storage.getIngredients('b');
    assert.equal(a.length,2);
    assert.equal(b.length,2);
    assert.equal(a[0].category?.userId,'a');
    assert.equal(b[0].category?.userId,'b');
    assert.equal(a[0].currentStock,'11.000');
    assert.equal(b[0].currentStock,'0.000');
    assert.notEqual(a[0].id,b[0].id);
    const rows = (await q('SELECT id,ingredient_id,quantity FROM recipe_ingredients ORDER BY id')).rows;
    assert.deepEqual(rows,[{id:'row1',ingredient_id:a[0].id,quantity:'23.456'},{id:'row2',ingredient_id:b[0].id,quantity:'44.000'}]);
    assert.equal((await q('SELECT ingredient_id FROM inventory_logs')).rows[0].ingredient_id,b[0].id);
    assert.equal(await storage.getIngredient('m','b'),undefined);
    assert.equal(await storage.updateIngredient('m',{name:'Other'},'b'),undefined);
    assert.equal(await storage.deleteIngredient('m','b'),false);
    assert.equal(await storage.deleteIngredientCategory('cat','a'),false);
    await assert.rejects(storage.addRecipeIngredient({recipeId:'rb',ingredientId:'m',quantity:'1',unit:'g'},'b'));
    await storage.updateIngredient('m',{costPerUnit:'99'},'a');
    await storage.deleteIngredient(a[1].id,'a');
    const added = await storage.createIngredient({name:'Papaya',unit:'g',costPerUnit:'12',allergens:[],categoryId:a[0].categoryId},'a');
    assert.equal((await storage.getIngredients('b','Papaya')).length,0);
    assert.equal((await storage.getSimilarIngredients('b',{name:'Papaya', unit:'g'})).length,0);
    await splitCatalog(client);
    assert.equal((await storage.getIngredients('a','Sugar')).length,0);
    const fresh = await storage.createUser({username:'fresh',password:'-'});
    const starter = await storage.getIngredients(fresh.id);
    assert.ok(starter.length >= 250);
    assert.equal(starter.length, starterIngredients.length);
    assert.equal(new Set(starter.map(i => normalizeIngredientText(i.name))).size, starter.length);
    assert.equal(new Set(starter.map(i => i.category?.name)).size, starterCategories.length);
    assert.ok(starter.every(i => i.category?.userId === fresh.id && !i.supplier && !i.expiryDate && Number(i.currentStock) === 0));
    assert.ok(starter.every(i => Number(i.costPerUnit) > 0 && ['kg', 'szt'].includes(i.unit)));
    assert.ok(!starter.some(i => ['Mango','Sugar','Papaya'].includes(i.name)));
    const egg = starter.find(i => i.name === 'Jajko M')!;
    assert.equal(egg.unit, 'szt');
    assert.equal(Number(egg.weightPerPieceG), 50);
    assert.deepEqual(egg.allergens, ['Jaja']);
    await storage.updateIngredient(egg.id, {costPerUnit:'9'}, fresh.id);
    const next = await storage.createUser({username:'another',password:'-'});
    const otherEgg = (await storage.getIngredients(next.id)).find(i => i.name === egg.name)!;
    assert.notEqual(otherEgg.categoryId, egg.categoryId);
    assert.notEqual(otherEgg.id, egg.id);
    assert.equal(otherEgg.costPerUnit, egg.costPerUnit);
    assert.equal((await storage.getIngredients('a')).length, 2);
    await storage.addRecipeIngredient({recipeId:'ra',ingredientId:added.id,quantity:'3',unit:'g'},'a');
    assert.equal((await storage.transferRecipes('a','b')).imported,1);
    const imported = await q(`SELECT i.user_id,i.name,i.cost_per_unit FROM recipe_ingredients ri
      JOIN recipes r ON r.id=ri.recipe_id JOIN ingredients i ON i.id=ri.ingredient_id
      WHERE r.user_id='b' AND r.name='Tart' ORDER BY i.name`);
    assert.deepEqual(imported.rows,[{user_id:'b',name:'Mango',cost_per_unit:'23.0000'}, {user_id:'b',name:'Papaya',cost_per_unit:'12.0000'}]);
  } finally {
    client.release(true);
    await pool.end();
  }
});
