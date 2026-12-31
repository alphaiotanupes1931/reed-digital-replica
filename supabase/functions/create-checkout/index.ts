import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY");
    if (!STRIPE_SECRET_KEY) throw new Error("Stripe not configured");

    const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2025-08-27.basil" });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const {
      invoice_id,
      pay_deposit,
      payment_type,
      include_maintenance,
      maintenance_price,
      maintenance_label,
      pay_monthly_plan,
    } = await req.json();
    if (!invoice_id) throw new Error("invoice_id is required");
    const mode: "payment" | "subscription" =
      payment_type === "subscription" || include_maintenance || pay_monthly_plan ? "subscription" : "payment";

    // Get invoice with client info
    const { data: invoice, error: invError } = await supabase
      .from("invoices")
      .select("*, clients(*)")
      .eq("id", invoice_id)
      .single();

    if (invError || !invoice) throw new Error("Invoice not found");
    if (invoice.status === "paid") throw new Error("Invoice already paid");

    const client = invoice.clients;
    const origin = req.headers.get("origin") || "https://reeddigitalgroup.com";
    const BRAND = "Reed Digital Group LLC";
    const LOGO_URL = "https://reeddigitalgroup.com/__l5e/assets-v1/b584cfee-989d-4ca0-af68-af931da8ce8f/rdg-header-logo.png";

    // Fee calculation: 2.9% + $0.30
    const FEE_RATE = 0.029;
    const FEE_FLAT = 1.30;
    const addFee = (amount: number) => Math.round((amount + amount * FEE_RATE + FEE_FLAT) * 100) / 100;

    // ── Monthly payment plan branch ─────────────────────────────────────────
    if (pay_monthly_plan) {
      if (invoice.payment_plan !== "monthly" || !invoice.plan_monthly_amount) {
        throw new Error("This invoice has no monthly payment plan configured.");
      }
      const months = Number(invoice.plan_months || 0);
      // Monthly amount + processing fee applied to each monthly charge.
      const monthlyTotal = addFee(Number(invoice.plan_monthly_amount));

      // Plan end date (when set) stored in metadata so it can be enforced after
      // the subscription is created (Checkout doesn't accept cancel_at directly).
      const cancelAt = invoice.plan_end_date
        ? Math.floor(new Date(invoice.plan_end_date as string).getTime() / 1000)
        : null;

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        customer_email: client.email,
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: `${invoice.service} — Monthly payment`,
                description: months
                  ? `${BRAND} · $${monthlyTotal.toFixed(2)}/month for ${months} months`
                  : `${BRAND} · $${monthlyTotal.toFixed(2)}/month, ongoing until cancelled`,
                images: [LOGO_URL],
              },
              unit_amount: Math.round(monthlyTotal * 100),
              recurring: { interval: "month" as const },
            },
            quantity: 1,
          },
        ],
        mode: "subscription",
        billing_address_collection: "auto",
        allow_promotion_codes: false,
        custom_text: {
          submit: { message: `You will be charged $${monthlyTotal.toFixed(2)} every month by ${BRAND}.` },
        },
        subscription_data: {
          description: `Monthly plan — ${invoice.service}`,
          metadata: {
            invoice_id: invoice.id,
            client_id: client.id,
            type: "invoice_monthly_plan",
            months: String(months),
            ...(cancelAt ? { cancel_at: String(cancelAt) } : {}),
          },
        },
        success_url: `${origin}/portal/thank-you`,
        cancel_url: `${origin}/portal?payment=cancelled`,
        metadata: {
          invoice_id: invoice.id,
          payment_type: "monthly_plan",
        },
      });

      await supabase
        .from("invoices")
        .update({
          stripe_checkout_session_id: session.id,
          payment_type: "subscription",
        })
        .eq("id", invoice.id);

      return new Response(JSON.stringify({ url: session.url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Part payments the owner has already written down come off what is charged.
    const alreadyPaid = Number(invoice.amount_paid || 0);
    const payDeposit = !!pay_deposit && !alreadyPaid && !invoice.deposit_paid;

    // Determine amount based on deposit or full payment
    let baseAmount: number;
    let description: string;

    if (payDeposit && invoice.deposit_required && invoice.deposit_amount) {
      baseAmount = invoice.deposit_amount;
      description = `Deposit for ${invoice.service}`;
    } else if (invoice.deposit_required && invoice.deposit_paid && invoice.deposit_amount) {
      baseAmount = invoice.price - invoice.deposit_amount - alreadyPaid;
      description = `Remaining balance for ${invoice.service}`;
    } else {
      baseAmount = invoice.price - alreadyPaid;
      description = alreadyPaid ? `Remaining balance for ${invoice.service}` : invoice.service;
    }
    baseAmount = Math.round(baseAmount * 100) / 100;
    if (!(baseAmount > 0)) throw new Error("Nothing is left to pay on this invoice");

    const paymentAmount = addFee(baseAmount);

    // Subscription mode disallows deposit-only payments and always charges full total monthly
    const isSubscription = mode === "subscription";
    const bundled = !!include_maintenance && !payDeposit;
    const finalUnitAmount = isSubscription && !bundled
      ? Math.round(addFee(invoice.price) * 100)
      : Math.round(paymentAmount * 100);
    const finalName = isSubscription && !bundled
      ? `${invoice.service} — Monthly payment`
      : `${description} — One-time payment`;

    // Build line items
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      {
        price_data: {
          currency: "usd",
          product_data: {
            name: finalName,
            description:
              isSubscription && !bundled
                ? `${BRAND} · billed every month`
                : `${BRAND} · one-time charge, invoice due ${invoice.due_date}`,
            images: [LOGO_URL],
          },
          unit_amount: finalUnitAmount,
          ...(isSubscription && !bundled
            ? { recurring: { interval: "month" as const } }
            : {}),
        },
        quantity: 1,
      },
    ];

    // Bundle monthly maintenance subscription, starting next month (use trial_end)
    let trialEnd: number | undefined;
    if (bundled) {
      const monthly = Number(maintenance_price);
      if (!monthly || monthly <= 0) throw new Error("Invalid maintenance_price");
      const monthlyTotal = addFee(monthly);
      lineItems.push({
        price_data: {
          currency: "usd",
          product_data: {
            name: `${maintenance_label || "Monthly Maintenance"} — Monthly payment`,
            description: `${BRAND} · billed monthly, first charge on the 1st of next month`,
            images: [LOGO_URL],
          },
          unit_amount: Math.round(monthlyTotal * 100),
          recurring: { interval: "month" as const },
        },
        quantity: 1,
      });
      const now = new Date();
      trialEnd = Math.floor(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0) / 1000
      );
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      customer_email: client.email,
      line_items: lineItems,
      mode,
      billing_address_collection: "auto",
      allow_promotion_codes: false,
      custom_text: {
        submit: {
          message: isSubscription
            ? `${BRAND} will charge this amount every month until cancelled.`
            : `This is a one-time payment to ${BRAND}.`,
        },
      },
      ...(bundled && trialEnd
        ? {
            subscription_data: {
              trial_end: trialEnd,
              metadata: {
                client_id: client.id,
                plan_label: maintenance_label || "Monthly Maintenance",
                monthly_base_price: String(maintenance_price),
                type: "maintenance_subscription_bundled",
              },
            },
          }
        : {}),
      success_url: `${origin}/portal/thank-you`,
      cancel_url: `${origin}/portal?payment=cancelled`,
      metadata: {
        invoice_id: invoice.id,
        is_deposit: payDeposit && invoice.deposit_required && invoice.deposit_amount ? "true" : "false",
        payment_type: isSubscription
          ? bundled
            ? "bundled_build_plus_subscription"
            : "subscription"
          : "one_time",
      },
    });

    await supabase
      .from("invoices")
      .update({
        stripe_checkout_session_id: session.id,
        payment_type: isSubscription ? "subscription" : "one_time",
      })
      .eq("id", invoice.id);

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("create-checkout error:", error?.message, error?.stack);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
