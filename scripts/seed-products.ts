import { getUncachableStripeClient, safeFailure } from "../server/stripeClient";
import { plans, type Plan } from "../shared/subscription";
async function seed(interval: Plan) {
  const stripe = await getUncachableStripeClient();
  const lookup = `pastry_pro_recurring_${interval}_${plans[interval]}_pln`;
  const existing = await stripe.prices.list({
    lookup_keys: [lookup],
    active: true,
  });
  if (existing.data.length) return;
  const product = await stripe.products.create(
    {
      name: interval === "year" ? "Pastry Pro – rok" : "Pastry Pro – miesiąc",
      description: "Automatyczne odnowienie • Auto-renewal",
      metadata: { plan: lookup },
    },
    { idempotencyKey: lookup + "_product" },
  );
  await stripe.prices.create(
    {
      product: product.id,
      currency: "pln",
      unit_amount: plans[interval] * 100,
      recurring: { interval },
      lookup_key: lookup,
    },
    { idempotencyKey: lookup + "_price" },
  );
}
Promise.all([seed("month"), seed("year")])
  .then(() => console.log("Stripe sandbox price ready"))
  .catch((e) => {
    console.error("Sandbox setup failed", safeFailure(e));
    process.exitCode = 1;
  });
