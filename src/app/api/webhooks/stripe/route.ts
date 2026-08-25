import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const signature = req.headers.get("stripe-signature");
    
    // Graceful fallback if Stripe is not yet configured (per user request)
    if (!process.env.STRIPE_SECRET_KEY) {
      console.warn("Stripe webhook received but STRIPE_SECRET_KEY is not configured. Ignoring.");
      return NextResponse.json({ received: true, ignored: true });
    }

    if (!signature) {
      return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 });
    }

    const payload = await req.text();
    // Placeholder: const event = stripe.webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET);
    // Placeholder: Handle checkout.session.completed

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: "Webhook Error" }, { status: 400 });
  }
}
