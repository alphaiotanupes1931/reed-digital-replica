export const HOME = "/home-office";

export const OWNER_NAV = [
  { label: "Every day", items: [["Home", HOME], ["Daily Planner", `${HOME}/planner`], ["Notes", `${HOME}/notes`]] },
  { label: "Money", items: [["Invoices", `${HOME}/invoices`], ["Clients", `${HOME}/clients`], ["Personal Bill Tracker", `${HOME}/bills`], ["Business Bill Tracker", `${HOME}/business`]] },
  { label: "Taxes", items: [["Taxes", `${HOME}/taxes`], ["My Accountant and Bank", `${HOME}/accounting`]] },
  { label: "Settings and help", items: [["Settings", `${HOME}/settings`], ["Get Help", `${HOME}/help`]] },
];
export const ACCOUNTANT_NAV = [
  { label: "Work", items: [["Clients", `${HOME}/accountant`]] },
  { label: "Settings and help", items: [["Settings", `${HOME}/settings`], ["Get Help", `${HOME}/help`]] },
];

/** Estimates live under Invoices in the menu. */
export const isAt = (pathname: string, to: string) =>
  to === HOME ? pathname === HOME : [to, ...(to === `${HOME}/invoices` ? [`${HOME}/estimates`] : [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** The menu group a page belongs to, shown above its heading. */
export const sectionOf = (pathname: string) =>
  [...OWNER_NAV, ...ACCOUNTANT_NAV].find((g) => g.items.some(([, to]) => isAt(pathname, to)))?.label ?? "Home Office";
