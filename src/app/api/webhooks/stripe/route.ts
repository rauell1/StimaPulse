import { NextResponse } from "next/server";
import { db } from "@/db";
import { organizations, stripeTransactions } from "@/db/schema";
import { eq } from "drizzle-orm";
// import Stripe from "stripe";

// const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" });
// const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(req: Request) {
  try {
    const payload = await req.text();
    // const sig = req.headers.get("stripe-signature");

    let event;

    try {
      // event = stripe.webhooks.constructEvent(payload, sig!, endpointSecret!);
      event = JSON.parse(payload); // Mocking event parsing for now
    } catch (err: any) {
      console.error("Stripe Webhook Error:", err.message);
      return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const organizationId = session.client_reference_id;
      const checkoutSessionId = session.id;
      const paymentIntentId = session.payment_intent;

      if (organizationId && checkoutSessionId) {
        await db().transaction(async (tx) => {
          // 1. Mark transaction as completed
          const [txRecord] = await tx.update(stripeTransactions)
            .set({ status: "completed", stripePaymentIntentId: paymentIntentId })
            .where(eq(stripeTransactions.checkoutSessionId, checkoutSessionId))
            .returning({ organizationId: stripeTransactions.organizationId });

          if (txRecord) {
            // 2. Upgrade organization tier
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + 30);

            await tx.update(organizations)
              .set({ planTier: "premium", planExpiresAt: expiresAt })
              .where(eq(organizations.id, txRecord.organizationId));
          }
        });
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("Stripe Webhook Processing Error:", error);
    return NextResponse.json({ error: "Server Error" }, { status: 500 });
  }
}
