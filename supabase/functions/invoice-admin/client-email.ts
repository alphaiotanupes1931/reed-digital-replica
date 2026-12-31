import type { SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { z } from "npm:zod@3.23.8";

const SITE = "https://reeddigitalgroup.com";
/** Accounts that use the Home Office without a subscription. Same list as the app's page frame. */
const OWNER_EMAILS = ["terellebony@gmail.com", "kimorataylor294@gmail.com"];
const Body = z.object({ kind: z.enum(["invoice", "reminder", "receipt", "estimate", "page", "message"]), id: z.string().uuid() });

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (v: string) => new Date(`${v.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const todayNY = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const fail = (status: number, error: string) => ({ status, error });

/**
 * Emails one client about one thing the signed-in person owns. The words, the link and the address
 * all come from their saved records, never from the request, so this can't be used to mail anyone else.
 */
export async function clientEmail(db: SupabaseClient, user: User, authorization: string, input: unknown): Promise<{ status: number; error?: string; success?: boolean }> {
  const parsed = Body.safeParse(input);
  if (!parsed.success) return fail(400, "That request isn't valid.");
  const { kind, id } = parsed.data;

  if (!user.email_confirmed_at) return fail(403, "Confirm your own email address first.");
  if (!OWNER_EMAILS.includes((user.email ?? "").toLowerCase())) {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ho-check-subscription`, {
      method: "POST", headers: { Authorization: authorization, apikey: Deno.env.get("SUPABASE_ANON_KEY")! },
    });
    const sub = await res.json().catch(() => null);
    if (!res.ok || !sub?.subscribed) return fail(403, "Sending email needs an active plan.");
  }

  const { data: p } = await db.from("profiles").select("business_name, full_name, business_email, business_phone").eq("user_id", user.id).maybeSingle();
  const business = p?.business_name?.trim() || p?.full_name?.trim();
  if (!business) return fail(400, "Add your business name in Settings first.");
  const replyTo = p?.business_email?.trim() || user.email!;

  const aboutClient = kind === "page" || kind === "message";
  const table = kind === "estimate" ? "estimates" : aboutClient ? "clients" : "invoices";
  const { data: row, error } = await db.from(table).select(aboutClient ? "*" : "*, clients(*)").eq("id", id).eq("owner_user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!row) return fail(404, "We couldn't find that.");
  const r = row as Record<string, any>;
  const client = aboutClient ? r : r.clients;
  if (!client?.email || client.removed_at) return fail(400, "This client has no email address. Add them to your clients again first.");

  let mail: { subject: string; heading: string; paragraphs: string[]; buttonLabel: string; url: string };
  let after: Record<string, unknown> | null = null;
  const hi = `Hi ${client.owner_name || client.company_name},`;

  if (aboutClient) {
    const url = `${SITE}/c/${client.portal_token}`;
    mail = kind === "page"
      ? { subject: `Your page with ${business}`, heading: "Your own page is ready", paragraphs: [hi, "You can see your invoices and files, and write to us, all in one place. No password is needed. Keep this link private, because anyone who has it can open your page."], buttonLabel: "Open my page", url }
      : { subject: `${business} sent you a message`, heading: "You have a new message", paragraphs: [hi, `${business} wrote to you. Press the button to read it and write back.`], buttonLabel: "Read my message", url };
  } else if (kind === "estimate") {
    if (r.invoice_id || !["draft", "sent"].includes(r.status)) return fail(400, "This estimate was already answered.");
    mail = { subject: `Estimate ${r.estimate_number} from ${business}`, heading: "Here is your price", paragraphs: [hi, `The price for ${r.service} is ${money(Number(r.price))}. It is good until ${day(r.valid_until)}.`, "Press the button to look it over and say yes or no."], buttonLabel: "See my estimate", url: `${SITE}/e/${r.share_token}` };
    after = { status: "sent" };
  } else {
    if (r.deactivated || r.hidden_from_client) return fail(400, "Your client can't see this invoice right now. Turn that on first.");
    if ((kind === "receipt") !== (r.status === "paid")) return fail(400, kind === "receipt" ? "This invoice isn't paid yet." : "This invoice is already paid.");
    const monthly = r.payment_plan === "monthly" && r.plan_monthly_amount;
    const total = Number(monthly ? r.plan_monthly_amount : r.price);
    const left = Math.max(total - (r.deposit_required && r.deposit_paid ? Number(r.deposit_amount || 0) : 0) - Number(r.amount_paid || 0), 0);
    const owed = `${money(left)}${monthly ? " a month" : ""}`;
    const url = `${SITE}/i/${r.share_token}`;
    if (kind === "receipt") {
      mail = { subject: `Receipt ${r.invoice_number} from ${business}`, heading: "Thank you for your payment", paragraphs: [hi, `We got your payment of ${money(total)} for ${r.service}. Your receipt is ready.`], buttonLabel: "See my receipt", url };
    } else if (kind === "reminder") {
      if (r.status === "draft") return fail(400, "Send the invoice first.");
      if (r.last_reminder_at && Date.now() - new Date(r.last_reminder_at).getTime() < 20 * 3600_000) return fail(400, "You already sent a reminder today. Try again tomorrow.");
      const late = r.due_date < todayNY();
      mail = { subject: `Reminder: invoice ${r.invoice_number} from ${business}`, heading: late ? "A friendly reminder" : "Your payment is due soon", paragraphs: [hi, `${owed} for ${r.service} ${late ? "was" : "is"} due on ${day(r.due_date)}.`, "If you already paid, thank you. You can ignore this email."], buttonLabel: "See my invoice", url };
      after = { last_reminder_at: new Date().toISOString() };
    } else {
      mail = { subject: `Invoice ${r.invoice_number} from ${business}`, heading: "Your invoice is ready", paragraphs: [hi, `Your invoice for ${r.service} is ready. ${owed} is due by ${day(r.due_date)}.`], buttonLabel: "See my invoice", url };
      if (r.status === "draft") after = { status: "sent" };
    }
  }

  const { subject, ...rest } = mail;
  const contact = `Questions? Reply to this email${p?.business_phone ? ` or call ${p.business_phone}` : ""}.`;
  const { data: sent, error: sendError } = await db.functions.invoke("send-transactional-email", {
    body: {
      templateName: "business-note", recipientEmail: client.email, fromName: business, replyTo,
      // The same press twice in a minute sends one email.
      idempotencyKey: `${kind}-${id}-${new Date().toISOString().slice(0, 16)}`,
      templateData: { ...rest, subject, businessName: business, contact },
    },
  });
  if (sendError) { console.error("client email failed", kind, sendError); return fail(502, "The email didn't go out. Please try again."); }
  if (sent?.success === false) return fail(400, "This person asked not to get emails. Copy the link and send it in a text instead.");
  if (after) {
    const { error: saveError } = await db.from(table).update(after).eq("id", id).eq("owner_user_id", user.id);
    if (saveError) throw saveError;
  }
  return { status: 200, success: true };
}
