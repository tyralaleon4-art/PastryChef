import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import express from 'express';
import session from 'express-session';
import { sql } from 'drizzle-orm';
import { db, pool } from './db';
import { registerRoutes } from './routes';
import { analyzeRecipes } from '../client/src/lib/recipe-analysis';
import { calculatePanScaleFactor, calculatePricing } from '@shared/recipeMetrics';
import type { RecipeWithDetails } from '@shared/schema';

test('demo: isolated data, restored sessions, pricing, read-only API and repeat entry', async t => {
  t.after(() => pool.end());
  await db.transaction(async tx => {
    for (const name of ['starter_kit','starter_copies','users','ingredients','categories','ingredient_categories','recipes','recipe_ingredients',
      'recipe_subrecipes','production_plans','production_plan_recipes']) {
      await tx.execute(sql.raw(`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`));
    }
    t.mock.method(db,'transaction',tx.transaction.bind(tx));
    t.mock.method(db,'select',tx.select.bind(tx));
    for (const key of ['recipes','ingredients','productionPlans'] as const) {
      t.mock.method(db.query[key],'findMany',tx.query[key].findMany.bind(tx.query[key]));
    }
    t.mock.method(db.query.recipes,'findFirst',tx.query.recipes.findFirst.bind(tx.query.recipes));
    const app = express();
    app.use(express.json(),session({secret:randomUUID(),saveUninitialized:false,resave:false}));
    const server = await registerRoutes(app);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      let cookie = '';
      const call = (path:string,method='GET') => fetch(`http://${addr.address}:${addr.port}/api/${path}`,{method,headers:{cookie}});
      await tx.execute(sql`INSERT INTO users(id,username,password) VALUES ('private','demo_pastry_pro','!')`);
      assert.equal((await call('auth/demo','POST')).status,409);
      await tx.execute(sql`UPDATE users SET username='private' WHERE id='private'`);
      await tx.execute(sql`INSERT INTO recipes(id,user_id,name) VALUES ('private','private','Private')`);
      const login = await call('auth/demo','POST');
      assert.equal(login.status,200);
      cookie = login.headers.get('set-cookie')!.split(';')[0];
      const user = await login.json();
      assert.ok(user.isDemo && !('password' in user));
      assert.deepEqual(await (await call('auth/me')).json(),user);
      assert.equal((await call('recipes/private')).status,404);
      assert.equal((await call('admin/users')).status,403);
      for (const [method,path] of [['POST','recipes'],['PUT','auth/profile'],['PATCH','ingredients'],['DELETE','production-plans/1'],
        ['POST','ai/recipe-photo'],['POST','recipes/import-photo'],['POST','ai/fill-nutrition'],['POST','conversations'],['POST','auth/register'],['POST','categories']]) {
        const blocked = await call(path,method);
        assert.equal(blocked.status,403);
        assert.equal((await blocked.json()).code,'DEMO_READ_ONLY');
      }
      const recipes:RecipeWithDetails[] = await (await call('recipes')).json();
      assert.equal(recipes.length,5);
      assert.ok(recipes.every(r=>r.userId===user.id && r.instructions?.length));
      const cake = recipes.find(r=>r.name.startsWith('Tort'))!;
      assert.equal(cake.recipeSubrecipes?.length,3);
      assert.ok((await (await call(`recipes/${cake.id}/nutrition`)).json()).totalCalories>0);
      const plans = await (await call('production-plans')).json();
      const report = analyzeRecipes(recipes,await (await call('ingredients')).json(),plans);
      assert.equal(report.active.length,1);
      assert.equal(report.active[0].productionPlanRecipes.length,2);
      const cost = report.ranking.find(r=>r.id===cake.id)!.totalCost;
      assert.equal(cost.toFixed(2),'49.73');
      assert.ok(report.activeCost > 2*cost);
      assert.equal(calculatePanScaleFactor(18,27),2.25);
      const pricing = calculatePricing({totalCost:cost,portions:10,packagingCost:5,targetFoodCostPercent:30,vatRatePercent:8});
      assert.equal(pricing.suggestedGrossTotal.toFixed(2),'197.03');
      const print = await (await call(`production-plans/${plans[0].id}/print`)).text();
      assert.match(print,/Lista zakupów/);
      assert.match(print,/Pasta pistacjowa/);
      assert.match(print,/1720.0 g/);
      assert.equal((await call('auth/logout','POST')).status,200);
      assert.equal((await call('auth/me')).status,401);
      const again = await call('auth/demo','POST');
      assert.equal((await again.json()).id,user.id);
      cookie = again.headers.get('set-cookie')!.split(';')[0];
      assert.equal((await (await call('recipes')).json()).length,5);
      assert.equal((await (await call('production-plans')).json()).length,1);
    } finally { server.close(); }
  });
});
