import express, { type Express } from "express";
import { getStripeSync, safeFailure, sandboxOrigin } from "./stripeClient";

export function registerStripeWebhook(app: Express) {
  if (!sandboxOrigin()) return;
  app.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      const signature = req.get("stripe-signature");
      if (!signature || !Buffer.isBuffer(req.body)) return res.sendStatus(400);
      try {
        await (await getStripeSync()).processWebhook(req.body, signature);
        res.json({ received: true });
      } catch (error) {
        console.warn("Stripe webhook failed", safeFailure(error));
        res.sendStatus(400);
      }
    },
  );
}
