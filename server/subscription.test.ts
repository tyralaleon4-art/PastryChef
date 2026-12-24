import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import express from 'express';
import { eq, sql } from 'drizzle-orm';
import { db, pool } from './db';
import { users } from '@shared/schema';
import { storage } from './storage';
import { registerRoutes } from './routes';

test('existing accounts, admin access, trial creation, expiry and renewal', async t => {
  t.after(() => pool.end());
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TEMP TABLE users (id varchar primary key default gen_random_uuid(), username text,
      password text, role text, display_name text, language text default 'pl', created_at timestamp) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO users(id,role) VALUES ('admin','admin'),('legacy','user')`);
    const statements = readFileSync('server/ensure-schema.ts','utf8').match(/ALTER TABLE "users" ADD COLUMN IF NOT EXISTS [^;]+;/g)!;
    assert.equal(statements.length,4);
    for (let pass=0;pass<2;pass++) for (const statement of statements) await tx.execute(sql.raw(statement));
    t.mock.method(storage, 'getUser', async (id:string) => (await tx.select().from(users).where(eq(users.id,id)))[0]);
    t.mock.method(storage, 'getAllUsers', () => tx.select().from(users));
    t.mock.method(storage, 'getUserByUsername', async () => undefined);
    t.mock.method(storage, 'createUser', async data => (await tx.insert(users).values(data).returning())[0]);
    t.mock.method(storage, 'updateUser', async (id:string,data) => (await tx.update(users).set(data).where(eq(users.id,id)).returning())[0]);
    t.mock.method(storage, 'getRecipes', async () => []);
    // Exercise the public handler through the full subscription middleware chain.
    const component = { allergens: [], vegan: true, glutenFree: true, lactoseFree: true };
    t.mock.method(db, 'execute', async () => ({ rows: [{
      product: 'Sorbet', part: component, ingredient: { ...component, name: 'Mango' }, incomplete: false,
    }] }));
    const cardPath = `public/recipes/${'a'.repeat(64)}`;
    const app = express();
    let actor = 'legacy';
    app.use(express.json());
    app.use((req,_res,next) => {
      Object.assign(req,{session:{userId:actor,destroy:(done:()=>void)=>done()}});
      next();
    });
    const server = await registerRoutes(app);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      const call = (path:string,method='GET',body?:object) => fetch(`http://${addr.address}:${addr.port}/api/${path}`,{
        method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
      });
      const legacy = await (await call('auth/me')).json();
      assert.equal(legacy.subscriptionStatus,'active');
      assert.equal(legacy.subscriptionExpiresAt,null);
      assert.equal((await call('recipes')).status,200);
      actor='admin';
      await tx.update(users).set({subscriptionStatus:'expired'}).where(eq(users.id,'admin'));
      const data = {email:'beta@example.org',subscriptionStatus:'trial',subscriptionExpiresAt:'2099-01-01T12:00:00.000Z'};
      const result = await call('admin/users','POST',{...data,username:'beta',password:crypto.randomUUID()});
      assert.equal(result.status,201);
      const {id} = await result.json();
      const rows = await (await call('admin/users')).json();
      const beta = rows.find((row:{id:string})=>row.id===id);
      for (const [key,value] of Object.entries(data)) assert.equal(beta[key],value);
      for (const row of rows) assert.ok(!('billingCustomerId' in row) && !('password' in row));
      const change = async (body:object) => {
        actor='admin';
        const response = await call(`admin/users/${id}`,'PUT',body);
        actor=id;
        return response.status;
      };
      assert.equal(await change({subscriptionStatus:'invalid'}),400);
      assert.equal((await call('recipes')).status,200);
      for (const update of [{subscriptionExpiresAt:'2001-01-01T00:00:00Z'}, {subscriptionExpiresAt:null,subscriptionStatus:'expired'}, {subscriptionStatus:'canceled'}]) {
        assert.equal(await change(update),200);
        for (const path of ['recipes','ingredients','production-plans','ai/recipe-chat']) {
          const response = await call(path,path.startsWith('ai/')?'POST':'GET');
          assert.equal(response.status,402);
          assert.deepEqual(await response.json(),{code:'SUBSCRIPTION_EXPIRED'});
        }
        const profile = await (await call('auth/me')).json();
        assert.equal(profile.email,data.email);
        assert.equal(profile.subscriptionStatus,update.subscriptionStatus ?? 'trial');
        assert.equal(profile.subscriptionExpiresAt,update.subscriptionExpiresAt ? new Date(update.subscriptionExpiresAt).toISOString() : null);
        assert.ok(!('password' in profile) && !('billingCustomerId' in profile));
        const card = await call(cardPath);
        assert.equal(card.status,200);
        assert.deepEqual((await card.json()).ingredients,['Mango']);
      }
      assert.equal((await call('auth/logout','POST')).status,200);
      actor = '';
      assert.equal((await call(cardPath)).status,200);
      assert.equal(await change({subscriptionStatus:'active',email:null}),200);
      assert.equal((await call('recipes')).status,200);
      assert.equal((await (await call('auth/me')).json()).email,null);
    } finally { server.close(); }
  });
});
