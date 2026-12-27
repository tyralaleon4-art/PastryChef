import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import express from 'express';
import session from 'express-session';
import { sql } from 'drizzle-orm';
import { db, pool } from './db';
import { registerRoutes } from './routes';
import { seller, termsVersion } from '@shared/legal';

test('public signup, session, trial, duplicates and subsequent login', async t => {
  t.after(() => pool.end());
  const filled = seller.address;
  seller.address = '';
  t.after(() => { seller.address = filled; });
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TEMP TABLE users (LIKE public.users INCLUDING ALL) ON COMMIT DROP`);
    await tx.execute(sql`CREATE TEMP TABLE ingredients (LIKE public.ingredients INCLUDING DEFAULTS) ON COMMIT DROP`);
    await tx.execute(sql`CREATE TEMP TABLE ingredient_categories (LIKE public.ingredient_categories INCLUDING DEFAULTS) ON COMMIT DROP`);
    for(const table of ['starter_kit','starter_copies'])await tx.execute(sql.raw(`CREATE TEMP TABLE ${table}(LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`));
    await tx.execute(sql`CREATE TEMP TABLE catalog_starter (id integer, categories jsonb, ingredients jsonb) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO catalog_starter VALUES (1,'[{"id":"cat","name":"Test"}]','[{"name":"Sugar","category_id":"cat","unit":"g","cost_per_unit":8}]')`);
    t.mock.method(db, 'transaction', tx.transaction.bind(tx));
    t.mock.method(db,'update',tx.update.bind(tx));
    t.mock.method(db, 'select', tx.select.bind(tx));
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
      assert.equal((await call('auth/register',{...form,username:' ab '})).status,400);
      assert.equal((await call('auth/register',{...form,username:' DEMO_PASTRY_PRO '})).status,409);
      const created = await call('auth/register',{...form,username:' TrialUser ',displayName:' Studio '});
      assert.equal(created.status,201);
      const user = await created.json();
      assert.equal(user.username,'trialuser');
      assert.equal(user.displayName,'Studio');
      assert.equal(user.role,'user');
      const seeded = await tx.execute(sql`SELECT i.name FROM ingredients i JOIN ingredient_categories c ON i.category_id=c.id WHERE i.user_id=${user.id} AND c.user_id=${user.id}`);
      assert.ok(seeded.rows.length >= 250);
      assert.ok(seeded.rows.some(row => row.name === 'Masło 82%'));
      assert.ok(!seeded.rows.some(row => row.name === 'Sugar'));
      assert.ok(user.trialStartedAt);assert.equal(user.lastLoginAt,null);
      assert.equal(user.subscriptionStatus,'trial');
      assert.ok(Math.abs(Date.parse(user.subscriptionExpiresAt)-Date.now()-30*86400000)<60000);
      assert.ok(!('password' in user) && !('billingCustomerId' in user));
      const cookie = created.headers.get('set-cookie')!.split(';')[0];
      assert.equal((await (await call('auth/me',undefined,cookie)).json()).id,user.id);
      const logout = await call('auth/logout',{},cookie);
      assert.equal(logout.status,200);
      assert.match(logout.headers.get('set-cookie')!, /connect.sid=; Path=\/; Expires=.*1970/);
      const signedOut = await call('auth/me',undefined,cookie);
      assert.equal(signedOut.status,401);
      assert.match(signedOut.headers.get('cache-control')!, /no-store/);
      const duplicate = await call('auth/register',{...form,username:'TrialUSER',email:'other@example.org'});
      assert.equal(duplicate.status,409);
      assert.equal((await duplicate.json()).code,'USERNAME_TAKEN');
      assert.equal((await call('auth/register',{...form,username:'Other',email:'TEST@example.org'})).status,409);
      const login=await call('auth/login',form);assert.equal(login.status,200);
      assert.ok((await (await call('auth/me',undefined,login.headers.get('set-cookie')!.split(';')[0])).json()).lastLoginAt);
      for (const [username, email] of [['abc', undefined]]) {
        assert.equal((await call('auth/register',{username,email,password:randomUUID()})).status,400);
      }
      const address = seller.address;
      seller.address = 'test';
      const terms = { username:'terms', email:'terms@example.org', password:randomUUID() };
      assert.equal((await call('auth/register',terms)).status,400);
      assert.equal((await call('auth/register',{...terms,acceptedTerms:'0'})).status,400);
      const accepted = await (await call('auth/register',{...terms,acceptedTerms:termsVersion})).json();
      assert.equal(accepted.termsVersion,termsVersion);
      assert.ok(accepted.termsAcceptedAt);
      seller.address = address;
      await tx.execute(sql`UPDATE users SET username='OldAccount', role='admin' WHERE id=${user.id}`);
      const existing = await call('auth/login',{...form,username:'OldAccount'});
      assert.equal(existing.status,200);
      assert.equal((await existing.json()).role,'admin');
    } finally { server.close(); }
  });
});
