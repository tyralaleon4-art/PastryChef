import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import express from 'express';
import session from 'express-session';
import { eq, sql } from 'drizzle-orm';
import { users } from '@shared/schema';
import { db, pool } from './db';
import { storage } from './storage';
import { registerRoutes } from './routes';

test('public signup, session, trial, duplicates and subsequent login', async t => {
  t.after(() => pool.end());
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TEMP TABLE users (LIKE public.users INCLUDING ALL) ON COMMIT DROP`);
    await tx.execute(sql`CREATE TEMP TABLE ingredients (LIKE public.ingredients INCLUDING DEFAULTS) ON COMMIT DROP`);
    await tx.execute(sql`CREATE TEMP TABLE ingredient_categories (LIKE public.ingredient_categories INCLUDING DEFAULTS) ON COMMIT DROP`);
    await tx.execute(sql`CREATE TEMP TABLE catalog_starter (id integer, categories jsonb, ingredients jsonb) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO catalog_starter VALUES (1,'[{"id":"cat","name":"Test"}]','[{"name":"Sugar","category_id":"cat","unit":"g","cost_per_unit":8}]')`);
    t.mock.method(db, 'transaction', tx.transaction.bind(tx));
    t.mock.method(storage, 'getUser', async (id:string) => (await tx.select().from(users).where(eq(users.id,id)))[0]);
    t.mock.method(storage, 'getUserByUsername', async (name:string) => (await tx.select().from(users).where(eq(users.username,name)))[0]);
    const app = express();
    app.use(express.json(),session({secret:randomUUID(),saveUninitialized:false,resave:false}));
    const server = await registerRoutes(app);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      const call = (path:string, body?:object, cookie='') => fetch(`http://${addr.address}:${addr.port}/api/${path}`, {
        method:body ? 'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body),
      });
      const form = { username:'TrialUser', email:'test@example.org', password:randomUUID() };
      assert.equal((await call('auth/register',{...form,password:'short'})).status,400);
      const created = await call('auth/register',form);
      assert.equal(created.status,201);
      const user = await created.json();
      assert.equal(user.role,'user');
      const seeded = await tx.execute(sql`SELECT i.name FROM ingredients i JOIN ingredient_categories c ON i.category_id=c.id WHERE i.user_id=${user.id} AND c.user_id=${user.id}`);
      assert.deepEqual(seeded.rows,[{name:'Sugar'}]);
      assert.equal(user.subscriptionStatus,'trial');
      assert.ok(Math.abs(Date.parse(user.subscriptionExpiresAt)-Date.now()-30*86400000)<60000);
      assert.ok(!('password' in user) && !('billingCustomerId' in user));
      const cookie = created.headers.get('set-cookie')!.split(';')[0];
      assert.equal((await (await call('auth/me',undefined,cookie)).json()).id,user.id);
      assert.equal((await call('auth/logout',{},cookie)).status,200);
      assert.equal((await call('auth/register',{...form,username:'trialuser',email:'other@example.org'})).status,409);
      assert.equal((await call('auth/register',{...form,username:'Other',email:'TEST@example.org'})).status,409);
      assert.equal((await call('auth/login',form)).status,200);
    } finally { server.close(); }
  });
});
