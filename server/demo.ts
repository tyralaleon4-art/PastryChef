import type { Express } from 'express';
import {deliver} from './starter-delivery';
import {readKit} from './starter-kit';
import { eq, sql } from 'drizzle-orm';
import { users, categories, ingredients, recipes, recipeIngredients, recipeSubrecipes, productionPlans, productionPlanRecipes } from '@shared/schema';
import { db } from './db';
import { createRateLimiter } from './rate-limit';

const username = 'demo_pastry_pro';
// Not a bcrypt hash. This system identity never supports password login.
const disabledPassword = '!pastry-pro-demo-v1';

// PLN/kg, allergen labels and approximate nutrition per 100 g.
const supplies: Record<string, [number,string[],number,number,number,number,number]> = {
  'Jaja': [18,['Eggs'],143,13,10,1,0],
  'Cukier': [4,[],400,0,0,100,0],
  'Mąka pszenna': [5,['Gluten'],350,10,1,74,3],
  'Kakao': [82,[],330,22,11,14,32],
  'Maliny': [32,[],52,1.2,0.7,5.4,6.5],
  'Pektyna NH': [185,[],190,0,0,10,75],
  'Śmietanka 36%': [24,['Milk'],344,2,36,3,0],
  'Czekolada 70%': [95,['Soybeans'],575,8,42,36,10],
  'Pasta pistacjowa': [155,['Nuts'],600,21,48,15,10],
  'Biała czekolada': [79,['Milk','Soybeans'],560,6,35,55,0],
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function seed(tx: Transaction, userId: string) {
  const [parts, cakes, desserts] = await tx.insert(categories).values(
    ['Półprodukty','Torty','Monoporcje'].map(name => ({userId,name}))
  ).returning();
  const stock = await tx.insert(ingredients).values(Object.entries(supplies).map(([name, [price,allergens,kcal,protein,fat,carbs,fiber]]) => ({
    userId, name, unit:'g', costPerUnit:String(price), allergens, supplier:'Hurtownia Demo',
    caloriesPer100g:String(kcal), proteinPer100g:String(protein), fatPer100g:String(fat),
    carbsPer100g:String(carbs), fiberPer100g:String(fiber), isGlutenFree:!allergens.includes('Gluten'),
    isLactoseFree:!allergens.includes('Milk'), isVegan:!allergens.some(a => a==='Eggs' || a==='Milk'),
  }))).returning();
  const byName = new Map(stock.map(i => [i.name,i]));
  async function add(name:string, categoryId:string, amounts:Record<string,number>, instructions:string[],
    children: [typeof recipes.$inferSelect,number][] = []) {
    const lines = Object.entries(amounts).map(([key,grams]) => ({item:byName.get(key)!,grams}));
    const components = [...lines.map(l => l.item), ...children.map(([child]) => child)];
    const grams = lines.reduce((n,l) => n+l.grams,0) + children.reduce((n,[,g]) => n+g,0);
    const [recipe] = await tx.insert(recipes).values({
      name, categoryId, userId, instructions, totalYieldGrams:String(grams),
      allergens:Array.from(new Set(components.flatMap(c => c.allergens ?? []))),
      isGlutenFree:components.every(c => c.isGlutenFree), isLactoseFree:components.every(c => c.isLactoseFree),
      isVegan:components.every(c => c.isVegan),
    }).returning();
    await tx.insert(recipeIngredients).values(lines.map(({item,grams}) => ({recipeId:recipe.id,ingredientId:item.id,quantity:String(grams),unit:'g'})));
    if (children.length) await tx.insert(recipeSubrecipes).values(children.map(([child,g]) => ({
      parentRecipeId:recipe.id, childRecipeId:child.id, quantity:String(g), unit:'g',
    })));
    return recipe;
  }
  const sponge = await add('Biszkopt kakaowy', parts.id, {Jaja:200,Cukier:100,'Mąka pszenna':75,Kakao:25},
    ['Ubij jaja z cukrem na puszystą masę.', 'Delikatnie wmieszaj przesianą mąkę i kakao.', 'Piecz w rancie 18 cm w 170°C przez około 30 minut. Wystudź.']);
  const jelly = await add('Żelka malinowa', parts.id, {Maliny:250,Cukier:45,'Pektyna NH':5},
    ['Zblenduj maliny i podgrzej do 40°C.', 'Wsyp pektynę wymieszaną z cukrem i gotuj minutę, mieszając.', 'Wylej do foremek i zamroź.']);
  const cream = await add('Krem czekoladowy 70%', parts.id, {'Śmietanka 36%':500,'Czekolada 70%':200},
    ['Podgrzej połowę śmietanki i zalej posiekaną czekoladę.', 'Zblenduj z pozostałą zimną śmietanką. Schłódź przez noc.', 'Ubij do uzyskania stabilnego kremu.']);
  const cake = await add('Tort Czekoladowy z Maliną (rant 18 cm)', cakes.id, {Maliny:100},
    ['Przekrój biszkopt na trzy blaty.', 'Przełóż kremem i żelką w rancie 18 cm.', 'Schłódź przez 6 godzin i udekoruj malinami.'],
    [[sponge,400],[jelly,300],[cream,700]]);
  const mini = await add('Monoporcja Pistacja–Malina', desserts.id, {'Śmietanka 36%':60,'Pasta pistacjowa':15,'Biała czekolada':25},
    ['Rozpuść czekoladę w połowie gorącej śmietanki i połącz z pastą.', 'Po przestudzeniu dodaj resztę ubitej śmietanki.', 'Napełnij formę musem, włóż żelkę i zamroź. Rozmrażaj w lodówce.'], [[jelly,20]]);
  const [plan] = await tx.insert(productionPlans).values({userId,name:'Plan produkcji — Weekend',status:'active'}).returning();
  await tx.insert(productionPlanRecipes).values([
    {planId:plan.id,recipeId:cake.id,targetWeight:'3000',targetUnit:'g'},
    {planId:plan.id,recipeId:mini.id,targetWeight:'1440',targetUnit:'g'},
  ]);
}

export function prepareDemo() {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(3784164)`);
    const existing = await tx.select().from(users).where(sql`lower(trim(${users.username})) = ${username}`);
    if (existing.length > 1) return null;
    const account = existing[0] ?? (await tx.insert(users).values({
      username, role:'demo', displayName:'Pracownia Demo', password:disabledPassword,
    }).returning())[0];
    if (account.role !== 'demo' || account.username !== username || account.password !== disabledPassword) return null;
    const [recipe] = await tx.select({id:recipes.id}).from(recipes).where(eq(recipes.userId,account.id)).limit(1);
    if (!recipe) await seed(tx,account.id);
    const [done]=(await tx.execute(sql`SELECT 1 FROM starter_copies WHERE user_id=${account.id} AND source='demo-initial'`)).rows;
    if(!done){
      const {document}=await readKit(tx);
      await deliver(tx,[account],document,true,[],true);
      await tx.execute(sql`INSERT INTO starter_copies(user_id,source,local_id) VALUES(${account.id},'demo-initial',${account.id})`);
    }
    return account;
  });
}

export function registerDemo(app:Express) {
  app.use('/api', (req,res,next) => {
    if (req.session?.userRole !== 'demo' || ['GET','HEAD','OPTIONS'].includes(req.method)
      || (req.method === 'POST' && /^\/auth\/logout\/?$/i.test(req.path))) return next();
    return res.status(403).json({code:'DEMO_READ_ONLY', message:'W trybie Demo nie można zapisywać zmian. Załóż darmowe konto, aby dodawać własne receptury.'});
  });
  const limit = createRateLimiter({windowMs:60000,max:20,keyGenerator:req => req.ip || req.socket.remoteAddress || 'unknown',message:'Too many demo requests'});
  app.post('/api/auth/demo', limit, async (req,res,next) => {
    if (req.session.userId) return res.status(409).json({message:'Already signed in'});
    try {
      const account = await prepareDemo();
      if (!account) return res.status(409).json({code:'DEMO_UNAVAILABLE'});
      req.session.regenerate(error => {
        if (error) return next(error);
        req.session.userId = account.id;
        req.session.userRole = account.role;
        req.session.demoLanguage = req.body?.language === 'en' ? 'en' : 'pl';
        req.session.save(err => {
          if (err) return next(err);
          const { password, billingCustomerId, ...safe } = account;
          res.json({...safe, language:req.session.demoLanguage,isDemo:true});
        });
      });
    } catch (error) { next(error); }
  });
}
