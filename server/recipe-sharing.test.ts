import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import express from 'express';
import { sql } from 'drizzle-orm';
import { insertRecipeSchema } from '@shared/schema';
import { db, pool } from './db';
import { registerRecipeSharing } from './recipe-sharing';

test('sharing: isolated migration, ownership, public fields, revocation and renewal', async t => {
  t.after(() => pool.end());
  assert.ok(!('publicShareToken' in insertRecipeSchema.parse({ name:'Test', publicShareToken:'invalid' })));
  await db.transaction(async tx => {
    // All fixture tables shadow the application tables only for this connection.
    await tx.execute(sql`CREATE TEMP TABLE recipes(id varchar primary key,user_id varchar,name text,
      is_active boolean default true, allergens json default '[]',is_vegan boolean default true,
      is_gluten_free boolean default true,is_lactose_free boolean default true) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO recipes(id,user_id,name) VALUES ('a','owner','Tort'),('b','owner','Krem'),('c','owner','Spód')`);
    const migration = readFileSync('server/ensure-schema.ts','utf8').match(/ALTER TABLE "recipes" ADD COLUMN IF NOT EXISTS "public_share_token" text;\s+CREATE UNIQUE INDEX[^;]+;/)![0];
    for (let i=0;i<2;i++) for (const query of migration.split(';').filter(Boolean)) await tx.execute(sql.raw(query));
    await tx.execute(sql`CREATE TEMP TABLE ingredients (LIKE recipes INCLUDING DEFAULTS) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO ingredients(id,name,allergens) VALUES ('i','Kakao','[]'),('j','Mleko','["Milk"]')`);
    await tx.execute(sql`UPDATE ingredients SET user_id='owner'`);
    await tx.execute(sql`CREATE TEMP TABLE recipe_ingredients(recipe_id varchar,ingredient_id varchar) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO recipe_ingredients VALUES ('a','i'),('b','i'),('c','j')`);
    await tx.execute(sql`CREATE TEMP TABLE recipe_subrecipes(parent_recipe_id varchar,child_recipe_id varchar) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO recipe_subrecipes VALUES ('a','b'),('b','c'),('c','a')`);
    const app = express();
    let actor = '';
    app.use((req,_res,next) => { if(actor) Object.assign(req,{ session:{ userId:actor } }); next(); });
    registerRecipeSharing(app, tx);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      const call = (who:string,method:string, path='/api/recipes/a/share') => {
        actor = who;
        return fetch(`http://${addr.address}:${addr.port}${path}`,{method});
      };
      const read = (token:string) => call('', 'GET', `/api/public/recipes/${token}`);
      const share = async () => {
        const response = await call('owner','POST');
        assert.equal(response.status,200);
        return (await response.json()).token;
      };
      assert.equal((await call('','POST')).status,401);
      assert.equal((await call('other','POST')).status,404);
      const token = await share();
      assert.ok(token === await share());
      assert.equal((await call('other','DELETE')).status,404);
      const response = await read(token);
      assert.equal(response.status,200);
      assert.deepEqual(await response.json(),{name:'Tort', ingredients:['Kakao','Mleko'],allergens:['Milk'],isVegan:false,isGlutenFree:true,isLactoseFree:false});
      assert.equal((await call('owner','DELETE')).status,204);
      assert.equal((await read(token)).status,404);
      const fresh = await share();
      assert.ok(token !== fresh);
      assert.equal((await read(token)).status,404);
      assert.equal((await read(fresh)).status,200);
      await tx.execute(sql`UPDATE recipes SET user_id='other' WHERE id='c'`);
      assert.equal((await read(fresh)).status,404);
      await tx.execute(sql`UPDATE recipes SET is_active=false WHERE id='a'`);
      assert.equal((await read(fresh)).status,404);
      assert.equal((await call('owner','POST')).status,404);
    } finally { server.close(); }
  });
});
