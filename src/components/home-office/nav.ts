export const HOME = "/home-office";

export const OWNER_NAV = [
  { label: "Workspace", items: [["Dashboard", HOME], ["Planner", `${HOME}/planner`], ["Notes", `${HOME}/notes`]] },
  { label: "Business", items: [["Invoices", `${HOME}/invoices`], ["Client Portal", `${HOME}/clients`], ["Bill Tracker", `${HOME}/bills`]] },
  { label: "Finance", items: [["Taxes", `${HOME}/taxes`], ["Accounting", `${HOME}/accounting`]] },
  { label: "Account", items: [["Settings", `${HOME}/settings`], ["Help", `${HOME}/help`]] },
];
export const ACCOUNTANT_NAV = [
  { label: "Workspace", items: [["Clients", `${HOME}/accountant`]] },
  { label: "Account", items: [["Settings", `${HOME}/settings`], ["Help", `${HOME}/help`]] },
];

/** The menu group a page belongs to, shown above its heading. */
export const sectionOf = (pathname: string) =>
  [...OWNER_NAV, ...ACCOUNTANT_NAV].find((g) => g.items.some(([, to]) => pathname === to || (to !== HOME && pathname.startsWith(`${to}/`))))?.label ?? "Home Office";
