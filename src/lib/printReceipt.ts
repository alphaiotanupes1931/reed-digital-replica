import { billedAmount, formatDate, formatMoney, invoiceTotals, InvoiceLike, itemsOf, lineTotal } from "@/lib/home-office";

export interface DocumentInvoice extends InvoiceLike {
  id: string;
  invoice_number?: string | null;
  issue_date?: string | null;
  created_at?: string | null;
  paid_at?: string | null;
  message?: string | null;
  payment_method?: string | null;
  plan_months?: number | null;
  plan_start_date?: string | null;
  plan_end_date?: string | null;
  deposit_due_date?: string | null;
}

export interface BusinessDetails {
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  logo_url?: string | null;
}

export interface DocumentOptions {
  invoice: DocumentInvoice;
  clientName?: string | null;
  clientEmail?: string | null;
  clientAddress?: string | null;
  business?: BusinessDetails | null;
}

const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const lines = (v?: string | null) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `<div>${esc(l)}</div>`).join("");
const longDate = (v?: string | null) => formatDate(v, { month: "long", day: "numeric", year: "numeric" });

const methodLabel = (v?: string | null) =>
  (v || "").split(",").map((m) => m.trim().toLowerCase()).filter(Boolean)
    .map((m) => (m === "stripe" ? "Card" : m === "zelle" ? "Zelle" : m === "cashapp" ? "Cash App" : m)).join(" or ");

export const documentTitle = (inv: DocumentInvoice, type: "invoice" | "receipt") =>
  `${type === "receipt" ? "Receipt" : "Invoice"} ${inv.invoice_number || inv.id.slice(0, 8).toUpperCase()}`;

export const SHEET_CSS = `
.inv { font-family:'Figtree',-apple-system,BlinkMacSystemFont,system-ui,sans-serif; color:#171512; background:#fff; padding:56px; font-size:13px; line-height:1.65; container-type:inline-size; }
.inv * { box-sizing:border-box; }
.inv h2, .inv h3 { font-family:'Outfit',-apple-system,BlinkMacSystemFont,system-ui,sans-serif; margin:0; letter-spacing:-.02em; }
.inv h2 { font-size:30px; font-weight:600; line-height:1.1; }
.inv h3 { font-size:12.5px; font-weight:600; margin-bottom:6px; letter-spacing:0; }
.inv-top { display:flex; align-items:flex-start; justify-content:space-between; gap:24px; }
.inv-logo { max-height:56px; max-width:180px; object-fit:contain; }
.inv .inv-name { font-size:17px; overflow-wrap:anywhere; }
.inv-muted { color:#77716a; }
.inv-cols { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:28px; margin-top:40px; overflow-wrap:anywhere; }
.inv-amount { font-family:'Outfit',-apple-system,BlinkMacSystemFont,system-ui,sans-serif; font-size:21px; font-weight:600; letter-spacing:-.02em; margin:40px 0 20px; }
.inv-amount span { color:#8a6812; }
.inv table { width:100%; border-collapse:collapse; }
.inv th { text-align:left; font-size:12px; font-weight:500; color:#77716a; padding:0 0 10px; border-bottom:1px solid #e4e0d9; }
.inv td { padding:14px 0; border-bottom:1px solid #efece6; vertical-align:top; overflow-wrap:anywhere; }
.inv th + th, .inv td + td { padding-left:16px; }
.inv .num { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
.inv-totals { margin:18px 0 0 auto; max-width:320px; }
.inv-totals div { display:flex; justify-content:space-between; gap:24px; padding:6px 0; font-variant-numeric:tabular-nums; }
.inv-totals .due { border-top:1px solid #171512; margin-top:8px; padding-top:12px; font-weight:600; font-size:15px; }
.inv-note { margin-top:36px; padding-top:20px; border-top:1px solid #efece6; white-space:pre-wrap; }
.inv-history { margin-top:44px; }
.inv-foot { margin-top:48px; padding-top:16px; border-top:1px solid #efece6; font-size:12px; color:#77716a; }
@container (max-width: 520px) { .inv-cols { grid-template-columns:1fr; gap:20px; } .inv .unit { display:none; } }
@media screen and (max-width: 640px) { .inv { padding:28px 22px; } }
@page { size:portrait; margin:.75in; }
@media print {
  /* Never wider than the text area of a letter page, even where a browser ignores the page margins above. */
  .inv { width:auto; max-width:7in; margin:0 auto; padding:0; font-size:9.5pt; line-height:1.5; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
  .inv h2 { font-size:18pt; }
  .inv h3 { font-size:9.5pt; margin-bottom:3pt; }
  .inv .inv-name { font-size:12pt; }
  .inv-logo { max-height:.6in; max-width:1.9in; }
  .inv-cols { gap:.25in; margin-top:.3in; }
  .inv-amount { font-size:13pt; margin:.3in 0 .15in; }
  .inv th { font-size:8.5pt; padding-bottom:5pt; }
  .inv td { padding:7pt 0; }
  .inv-totals { margin-top:8pt; max-width:2.8in; }
  .inv-totals div { padding:3pt 0; }
  .inv-totals .due { font-size:11pt; margin-top:4pt; padding-top:6pt; }
  .inv-note { margin-top:.25in; padding-top:10pt; }
  .inv-history, .inv-foot { margin-top:.3in; }
  .inv-foot { font-size:8.5pt; padding-top:8pt; }
  .inv thead { display:table-header-group; }
  .inv tr, .inv-totals, .inv-foot, .inv-top, .inv-cols { break-inside:avoid; }
  .inv-amount { break-after:avoid; }
}
`;

/** The one invoice/receipt layout, used on screen, on the share page and in print. Every value is escaped. */
export function sheetHtml(opts: DocumentOptions, type: "invoice" | "receipt"): string {
  const { invoice: inv, clientName, clientEmail, clientAddress } = opts;
  // Only ever the sender's own details; anything they have not filled in is left out.
  const business: BusinessDetails = opts.business ?? { name: "" };
  const isReceipt = type === "receipt";
  const monthly = inv.payment_plan === "monthly";
  const items = itemsOf(inv);
  const itemised = Array.isArray(inv.line_items) && inv.line_items.length > 0;
  const t = itemised ? invoiceTotals(items, Number(inv.discount || 0), Number(inv.tax_rate || 0)) : null;
  const total = billedAmount(inv);
  const number = inv.invoice_number || inv.id.slice(0, 8).toUpperCase();
  const issued = longDate(inv.issue_date || inv.created_at);
  const paidOn = longDate(inv.paid_at || inv.created_at);
  const deposit = inv.deposit_required ? Number(inv.deposit_amount || 0) : 0;
  const depositPaid = inv.deposit_paid && inv.status !== "paid" ? deposit : 0;
  const due = Math.max(total - depositPaid, 0);
  const settled = !isReceipt && inv.status === "paid";
  const perMonth = monthly ? " per month" : "";

  return `<div class="inv">
    <div class="inv-top">
      <div><h2>${isReceipt ? "Receipt" : "Invoice"}</h2><div class="inv-muted" style="margin-top:6px">${esc(number)}</div></div>
      ${business.logo_url ? `<img class="inv-logo" src="${esc(business.logo_url)}" alt="${esc(business.name)}">` : `<h3 class="inv-name">${esc(business.name)}</h3>`}
    </div>
    <div class="inv-cols">
      <div><h3>From</h3><div>${esc(business.name)}</div>${lines(business.address)}${lines(business.email)}${lines(business.phone)}</div>
      <div><h3>Bill to</h3><div>${esc(clientName || "Client")}</div>${lines(clientAddress)}${lines(clientEmail)}</div>
      <div><h3>Details</h3>
        <div>Issued ${esc(issued)}</div>
        <div>${isReceipt ? `Paid ${esc(paidOn)}` : `Due ${esc(longDate(inv.due_date))}`}</div>
        ${monthly ? `<div>Monthly from ${esc(longDate(inv.plan_start_date))}</div><div>${inv.plan_months ? `${inv.plan_months} payments` : "Until cancelled"}</div>` : ""}
        ${!isReceipt && inv.payment_method ? `<div>Pay by ${esc(methodLabel(inv.payment_method).toLowerCase())}</div>` : ""}
      </div>
    </div>
    <div class="inv-amount">${isReceipt || settled ? `<span>${formatMoney(total)}</span> paid on ${esc(paidOn)}` : `<span>${formatMoney(due)}</span>${perMonth} due ${esc(longDate(inv.due_date))}`}</div>
    <table>
      <thead><tr><th>Description</th><th class="num">Qty</th><th class="num unit">Unit price</th><th class="num">Amount</th></tr></thead>
      <tbody>${items.map((i) => `<tr><td>${esc(i.description)}</td><td class="num">${esc(i.quantity)}</td><td class="num unit">${formatMoney(i.unit_price)}</td><td class="num">${formatMoney(lineTotal(i))}</td></tr>`).join("")}</tbody>
    </table>
    <div class="inv-totals">
      ${t && (t.discount || t.tax) ? `<div><span>Subtotal</span><span>${formatMoney(t.subtotal)}</span></div>` : ""}
      ${t?.discount ? `<div><span>Discount</span><span>−${formatMoney(t.discount)}</span></div>` : ""}
      ${t?.tax ? `<div><span>Tax (${esc(Number(inv.tax_rate))}%)</span><span>${formatMoney(t.tax)}</span></div>` : ""}
      ${depositPaid ? `<div><span>Total</span><span>${formatMoney(total)}</span></div><div><span>Deposit paid</span><span>−${formatMoney(depositPaid)}</span></div>` : ""}
      <div class="due"><span>${isReceipt || settled ? "Amount paid" : monthly ? "Due each month" : "Amount due"}</span><span>${formatMoney(isReceipt ? total : due)}</span></div>
      ${!isReceipt && deposit && !inv.deposit_paid ? `<div class="inv-muted"><span>Deposit due ${esc(longDate(inv.deposit_due_date))}</span><span>${formatMoney(deposit)}</span></div>` : ""}
    </div>
    ${inv.message ? `<div class="inv-note">${esc(inv.message)}</div>` : ""}
    ${isReceipt ? `<div class="inv-history"><h3 class="inv-name" style="margin-bottom:12px">Payment history</h3><table>
      <thead><tr><th>Payment method</th><th>Date</th><th class="num">Amount paid</th></tr></thead>
      <tbody><tr><td>${esc(methodLabel(inv.payment_method) || "Payment")}</td><td>${esc(paidOn)}</td><td class="num">${formatMoney(total)}</td></tr></tbody></table></div>` : ""}
    <div class="inv-foot">${business.name ? `${esc(business.name)} · ` : ""}Thank you for your business.</div>
  </div>`;
}

function printDocument(opts: DocumentOptions, type: "invoice" | "receipt"): boolean {
  const w = window.open("", "_blank", "width=900,height=1100");
  if (!w) return false;
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=816">
    <title>${esc(documentTitle(opts.invoice, type))}</title>
    <style>body { margin:0; background:#fff; } @media screen { .inv { max-width:816px; margin:0 auto; } } ${SHEET_CSS}</style></head><body>${sheetHtml(opts, type)}
    <script>window.onload = function () { setTimeout(function () { window.print(); }, 300); };</script></body></html>`);
  w.document.close();
  return true;
}

/** Opens the paid receipt and the browser's print / save as PDF dialog. */
export const printReceipt = (opts: DocumentOptions) => printDocument(opts, "receipt");
/** Opens the invoice and the browser's print / save as PDF dialog. */
export const printInvoice = (opts: DocumentOptions) => printDocument(opts, "invoice");
