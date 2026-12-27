import { getUncachableStripeClient, safeFailure } from "../server/stripeClient";
import { annualPlan } from "../shared/subscription";
async function seed() {
  const stripe = await getUncachableStripeClient();
  const lookup = `pastry_pro_year_${annualPlan.price}_pln`;
  const existing = await stripe.prices.list({
    lookup_keys: [lookup],
    active: true,
  });
  if (existing.data.length) return;
  const product = await stripe.products.create(
    {
      name: "Pastry Pro – 12 miesięcy",
      description:
        "Jednorazowo, bez automatycznego odnowienia • One-time payment",
      metadata: { plan: lookup },
    },
    { idempotencyKey: lookup + "_product" },
  );
  await stripe.prices.create(
    {
      product: product.id,
      currency: "pln",
      unit_amount: annualPlan.price * 100,
      lookup_key: lookup,
    },
    { idempotencyKey: lookup + "_price" },
  );
}
seed()
  .then(() => console.log("Stripe sandbox price ready"))
  .catch((e) => {
    console.error("Sandbox setup failed", safeFailure(e));
    process.exitCode = 1;
  });
