import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import Stripe from "https://esm.sh/stripe@14.21.0";

serve(async (req) => {
  try {
    const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY");
    const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    
    if (!STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY not configured");

    const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2023-10-16" });
    const body = await req.text();
    const signature = req.headers.get("stripe-signature");

    let event: Stripe.Event;

    if (STRIPE_WEBHOOK_SECRET && signature) {
      event = stripe.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET);
    } else {
      event = JSON.parse(body) as Stripe.Event;
    }

    if (event.type === "checkout.session.completed") {
      // Never trust the posted body: read the session back from Stripe so a forged
      // request cannot mark an invoice as paid.
      const posted = event.data?.object as Stripe.Checkout.Session;
      if (typeof posted?.id !== "string" || !posted.id.startsWith("cs_")) throw new Error("Invalid session");
      const session = await stripe.checkout.sessions.retrieve(posted.id);
      if (session.payment_status === "unpaid") {
        return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
      }
      const invoiceId = session.metadata?.invoice_id;
      const isDeposit = session.metadata?.is_deposit === "true";
      const paymentType = session.metadata?.payment_type || "one_time";

      if (invoiceId) {
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );

        if (isDeposit) {
          // Mark deposit as paid
          await supabase
            .from("invoices")
            .update({
              deposit_paid: true,
              stripe_payment_intent_id: session.payment_intent as string,
            })
            .eq("id", invoiceId);
        } else {
          // Full payment or remaining balance
          const hasSubscription =
            paymentType === "subscription" ||
            paymentType === "monthly_plan" ||
            paymentType === "bundled_build_plus_subscription";
          await supabase
            .from("invoices")
            .update({
              status: "paid",
              stripe_payment_intent_id: session.payment_intent as string,
              stripe_subscription_id: hasSubscription
                ? (session.subscription as string)
                : null,
              payment_type: paymentType,
            })
            .eq("id", invoiceId);
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
});
