import { matchPath } from "react-router-dom";

const RDG = "Reed Digital Group", HO = "Home Office";
/** The browser tab's name for each address, most exact first. A page that knows more (a post, a client's name) sets its own with `usePageTitle`. */
const TITLES: [string, string][] = [
  ["/", `${RDG} | Digital Solutions`],
  ["/government", `Government | ${RDG}`],
  ["/pricing", `Pricing | ${RDG}`],
  ["/services", `Services | ${RDG}`],
  ["/nonprofits", `Nonprofits | ${RDG}`],
  ["/portfolio", `Our Work | ${RDG}`],
  ["/testimonials", `Client Reviews | ${RDG}`],
  ["/about", `About Us | ${RDG}`],
  ["/blog", `Blog | ${RDG}`],
  ["/blog/:slug", `Blog | ${RDG}`],
  ["/faq", `Questions and Answers | ${RDG}`],
  ["/contact", `Contact Us | ${RDG}`],
  ["/capability-statement", `Capability Statement | ${RDG}`],
  ["/case-study/:slug", `Case Study | ${RDG}`],
  ["/thank-you", `Thank You | ${RDG}`],
  ["/referral", `Refer a Client | ${RDG}`],
  ["/portal", `Pay Your Invoice | ${RDG}`],
  ["/portal/thank-you", `Payment Complete | ${RDG}`],
  ["/unsubscribe", "Stop These Emails"],
  ["/i/:token", "Invoice"],
  ["/e/:token", "Estimate"],
  ["/c/:token", "Your page"],
  ["/accountant/:token", `Shared Records | ${HO}`],
  ["/home-office", `Home Office 101 | ${RDG}`],
  ["/home-office/welcome", `${HO} | ${RDG}`],
  ["/home-office/login", `Sign in | ${HO}`],
  ["/home-office/forgot-password", `Forgot Password | ${HO}`],
  ["/home-office/reset-password", `New Password | ${HO}`],
  ["/home-office/recovery-setup", `Keep Your Account Safe | ${HO}`],
  ["/home-office/onboarding", `Set Up | ${HO}`],
  ["/home-office/invoices", `Invoices | ${HO}`],
  ["/home-office/invoices/new", `Make an Invoice | ${HO}`],
  ["/home-office/invoices/:id", `Invoice | ${HO}`],
  ["/home-office/invoices/:id/edit", `Change Invoice | ${HO}`],
  ["/home-office/estimates/new", `Make an Estimate | ${HO}`],
  ["/home-office/estimates/:id", `Estimate | ${HO}`],
  ["/home-office/estimates/:id/edit", `Change Estimate | ${HO}`],
  ["/home-office/clients", `Clients | ${HO}`],
  ["/home-office/clients/:id", `Client | ${HO}`],
  ["/home-office/bills", `Personal Bill Tracker | ${HO}`],
  ["/home-office/business", `Business Bill Tracker | ${HO}`],
  ["/home-office/notes", `Notes | ${HO}`],
  ["/home-office/planner", `Daily Planner | ${HO}`],
  ["/home-office/taxes", `Taxes | ${HO}`],
  ["/home-office/accounting", `My Accountant and Bank | ${HO}`],
  ["/home-office/accountant", `Clients | ${HO}`],
  ["/home-office/settings", `Settings | ${HO}`],
  ["/home-office/help", `Get Help | ${HO}`],
  ["/apps/login", `Sign in | ${HO}`],
  ["/apps/reset-password", `New Password | ${HO}`],
  ["/apps/onboarding", `Set Up | ${HO}`],
  ["/apps/legal/terms", `Terms of Service | ${RDG}`],
  ["/apps/legal/privacy", `Privacy Policy | ${RDG}`],
];
export const NOT_FOUND_TITLE = `Page Not Found | ${RDG}`;

const exact = new Map(TITLES);
export function titleFor(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  return exact.get(path) ?? TITLES.find(([pattern]) => matchPath(pattern, path))?.[1] ?? NOT_FOUND_TITLE;
}
