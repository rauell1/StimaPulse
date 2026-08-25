import { db } from "@/db";
import { stripeTransactions } from "@/db/schema";
// import Stripe from "stripe";

// const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" });

export async function createCheckoutSession(organizationId: string, amount: number, currency: string = "usd") {
  // In a real implementation:
  /*
  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    line_items: [{ price_data: { currency, product_data: { name: "Premium Tier" }, unit_amount: amount }, quantity: 1 }],
    mode: "payment",
    client_reference_id: organizationId,
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/workspace?success=true`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/workspace?canceled=true`,
  });
  */

  const mockSessionId = "cs_test_" + Date.now();
  const mockUrl = "https://checkout.stripe.com/pay/" + mockSessionId;

  await db().insert(stripeTransactions).values({
    organizationId,
    checkoutSessionId: mockSessionId,
    amount: amount.toString(),
    currency,
    status: "pending"
  });

  return { url: mockUrl, sessionId: mockSessionId };
}
