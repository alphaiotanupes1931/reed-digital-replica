import { describe, expect, it } from "vitest";
import { sheetHtml } from "@/lib/printReceipt";

const invoice = { id: "11111111-1111-4111-8111-111111111111", invoice_number: "INV-0001", service: "Kitchen repair", price: 500, status: "sent", due_date: "2026-12-31" };
const sheet = (business: Parameters<typeof sheetHtml>[0]["business"], type: "invoice" | "receipt" = "invoice") => {
  const el = document.createElement("div");
  el.innerHTML = sheetHtml({ invoice, clientName: "Harbor Bakery", business }, type);
  return el;
};

describe("invoice branding", () => {
  it("shows the sender's own logo and contact details", () => {
    const el = sheet({ name: "Ellis Studio", email: "pay@ellis.example", phone: "410-555-0100", address: "4 Main St", logo_url: "data:image/png;base64,AAAA" });
    expect(el.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAAA");
    for (const v of ["Ellis Studio", "pay@ellis.example", "410-555-0100", "4 Main St"]) expect(el.textContent).toContain(v);
  });

  it("shows the company name in text when there is no logo", () => {
    const el = sheet({ name: "Ellis Studio" });
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector(".inv-top")?.textContent).toContain("Ellis Studio");
  });

  it("never falls back to another company", () => {
    for (const type of ["invoice", "receipt"] as const) for (const b of [null, undefined, { name: "" }, { name: "Ellis Studio" }]) {
      expect(sheet(b, type).innerHTML).not.toMatch(/reed ?digital|rdg/i);
    }
  });
});
