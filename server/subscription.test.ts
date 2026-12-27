import { subscriptionInfo, annualPlan, planPrice, taxNote } from "@shared/subscription";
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
      password text, role text, display_name text, language text default 'pl', created_at timestamp, verified_email text, terms_version text, terms_accepted_at timestamptz) ON COMMIT DROP`);
    await tx.execute(sql`INSERT INTO users(id,role) VALUES ('admin','admin'),('legacy','user')`);
    const statements = readFileSync('server/ensure-schema.ts','utf8').match(/ALTER TABLE "users" ADD COLUMN IF NOT EXISTS [^;]+;/g)!;
    assert.equal(statements.length,8);
    for (let pass=0;pass<2;pass++) for (const statement of statements) await tx.execute(sql.raw(statement));
    await tx.execute(sql`CREATE TEMP TABLE subscription_requests (LIKE public.subscription_requests INCLUDING ALL) ON COMMIT DROP`);
    for(const table of ['notices','access_history'])await tx.execute(sql.raw(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`));
    t.mock.method(db,'transaction',tx.transaction.bind(tx));
    t.mock.method(db,'select',tx.select.bind(tx));
    t.mock.method(db,'insert',tx.insert.bind(tx));
    t.mock.method(db,'update',tx.update.bind(tx));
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
        for (const path of ['recipe-data/export','recipes','ingredients','production-plans','ai/recipe-chat']) {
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
      const request='auth/subscription-request';
      const inbox='admin/subscription-requests';
      assert.equal((await call(request,'POST',{message:'  '})).status,400);
      assert.equal((await call(request,'POST',{message:'Renew',userId:'legacy'})).status,201);
      assert.equal((await call(request,'POST',{message:'Again'})).status,409);
      assert.equal((await call(inbox)).status,402);
      actor='legacy';
      assert.equal(await (await call(request)).json(),null);
      assert.equal((await call(inbox)).status,403);
      actor='admin';
      const [entry]=await (await call(inbox)).json();
      assert.equal(entry.userId,id);
      const replyPath=inbox+'/'+entry.requestId;
      assert.equal((await call(replyPath,'POST',{reply:'Contact us'})).status,204);
      assert.deepEqual(await (await call(inbox)).json(),[]);
      actor=id;
      assert.equal((await (await call(request)).json()).reply,'Contact us');
      assert.equal((await call('recipes')).status,402);
      assert.equal((await call(request,'POST',{message:'Help'})).status,201);
      actor='admin';
      assert.equal((await call(replyPath,'POST',{reply:'Old'})).status,409);
      actor=id;
      assert.equal((await call('auth/logout','POST')).status,200);
      actor = '';
      assert.equal((await call(cardPath)).status,200);
      assert.equal(await change({subscriptionStatus:'active',email:null}),200);
      assert.equal((await call('recipes')).status,200);
      assert.equal((await (await call('auth/me')).json()).email,null);
      const history=`admin/access-history/${id}`;
      assert.equal((await call(history)).status,403);
      assert.equal((await call('admin/notice','PUT',{withdraw:true})).status,403);
      assert.equal((await call(`admin/users/${id}`,'PUT',{accessKind:'vip'})).status,403);
      assert.equal(await change({accessKind:'fake'}),400);
      assert.equal(await change({accessKind:'vip'}),200);
      const vip=await (await call('auth/me')).json();assert.equal(vip.accessKind,'vip');assert.equal(vip.role,'user');
      assert.equal(await change({accessKind:'paid'}),200);
      assert.equal((await (await call('auth/me')).json()).convertedAt,null);
      await tx.update(users).set({trialStartedAt:new Date(),subscriptionStatus:'trial',accessKind:'standard'}).where(eq(users.id,id));
      assert.equal(await change({subscriptionStatus:'active',accessKind:'paid'}),200);
      assert.ok((await (await call('auth/me')).json()).convertedAt);
      actor='admin';
      const log=await (await call(history)).json();assert.ok(log.some((row:any)=>row.actor==='admin'&&row.before.accessKind==='vip'&&row.after.accessKind==='paid'));
      assert.ok(!JSON.stringify(log).includes('password'));
      assert.equal((await call('admin/users/admin','PUT',{role:'user'})).status,400);
      assert.equal((await call('admin/notice','PUT',{body:'Hello',expiresAt:'2000-01-01T00:00:00Z'})).status,400);
      assert.equal((await call('admin/notice','PUT',{body:'Hello',expiresAt:'2099-01-01T00:00:00Z'})).status,204);
      actor=id;assert.equal((await (await call('notice')).json()).body,'Hello');
      await tx.execute(sql`update notices set expires_at=now()-interval '1 hour'`);
      assert.equal(await (await call('notice')).json(),null);
    } finally { server.close(); }
  });
});

test('subscription milestones use elapsed time across offsets and DST, including indefinite and exempt accounts',()=>{
 const now=Date.parse('2026-03-28T12:00:00+01:00');
 const trial={role:'user',subscriptionStatus:'trial' as const};
 for(const [days,warning] of [[8,null],[7,7],[4,7],[3,3],[2,3],[1,1]] as const){
  const view=subscriptionInfo({...trial,subscriptionExpiresAt:new Date(now+days*86400000)},now);
  assert.equal(view.days,days);assert.equal(view.warning,warning);assert.equal(view.status,'trial');
 }
 const until='2026-03-29T13:00:00+02:00';
 const account={...trial,subscriptionExpiresAt:until};
 assert.equal(subscriptionInfo(account,now).days,1);
 assert.equal(subscriptionInfo(account,Date.parse(until)+1).status,'expired');
 assert.equal(subscriptionInfo({...trial,subscriptionStatus:'canceled'},now).status,'canceled');
 assert.equal(subscriptionInfo({role:'admin',subscriptionStatus:'expired'},now).status,'admin');
 assert.equal(subscriptionInfo({role:'demo'},now).status,'demo');
 const active=subscriptionInfo({role:'user',subscriptionStatus:'active'},now);
 assert.equal(active.days,null);assert.equal(active.warning,null);assert.equal(active.status,'active');
 for(const pl of [true,false]){
   assert.match(planPrice(pl,true),pl?/zł/:/PLN/);
   assert.match(taxNote(pl,true),/VAT/);
   if(annualPlan.vat==='pending')assert.doesNotMatch(planPrice(pl,false),/\d/);
 }
});
