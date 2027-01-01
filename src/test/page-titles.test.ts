import { describe, expect, it, vi } from "vitest";
import { titleFor } from "@/lib/page-titles";
import { friendlyError } from "@/lib/home-office";

describe("browser titles", () => {
  it.each([
    ["/home-office", "Home Office 101 | Reed Digital Group"],
    ["/home-office/login", "Sign in | Home Office"],
    ["/home-office/invoices", "Invoices | Home Office"],
    ["/home-office/invoices/new", "Make an Invoice | Home Office"],
    ["/i/abc", "Invoice"],
    ["/e/abc", "Estimate"],
    ["/c/abc", "Your page"],
    ["/no-such-page", "Page Not Found | Reed Digital Group"],
  ])("%s is called %s", (path, title) => expect(titleFor(path)).toBe(title));
});

describe("error words", () => {
  it("never shows technical text", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const e of [
      { code: "23503", message: 'insert or update on table "invoices" violates foreign key constraint "x".' },
      new TypeError("Cannot read properties of undefined."),
      new Error("Unknown action"), new Error("Stripe error: No such charge: ch_1"), { code: "PGRST301", message: "Bad thing." },
    ]) expect(friendlyError(e)).not.toMatch(/constraint|undefined|Unknown action|ch_1|Bad thing/);
  });
  it("keeps the messages we wrote", () => expect(friendlyError(new Error("Use an image smaller than 8 MB."))).toBe("Use an image smaller than 8 MB."));
});
