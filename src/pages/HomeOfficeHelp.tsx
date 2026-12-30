import { Link } from "react-router-dom";
import { PageHeader, Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/hooks/use-home-office";

const GUIDES = [
  ["Send an invoice", "Create it, then copy its link or write an email from the invoice page. Your client doesn't need an account.", "/home-office/invoices", "Open Invoices"],
  ["Mark a bill as paid", "Check the box beside it. Each month keeps its own record, so next month starts fresh.", "/home-office/bills", "Open Bill Tracker"],
  ["Change what appears on invoices", "Your business name, logo, address and contact details live in one place.", "/home-office/settings", "Open Settings"],
];

export default function HomeOfficeHelp() {
  const { isAccountant } = useAccount();
  return (
    <>
      <PageHeader title="Help" description="Quick answers, and a person when you need one." />
      <div className="grid max-w-3xl gap-6">
        {!isAccountant && (
          <Panel flush title="Common questions">
            <ul className="divide-y divide-border/70">
              {GUIDES.map(([title, body, to, label]) => (
                <li key={to} className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
                  <div><h3 className="text-[15px] font-semibold tracking-tight">{title}</h3><p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p></div>
                  <Button variant="soft" asChild className="self-start sm:self-auto"><Link to={to}>{label}</Link></Button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="Contact support" description="For a problem, a question or something you'd like added.">
          <a href="mailto:treed@reeddigitalgroup.com?subject=Home%20Office%20help" className="text-[15px] font-medium underline-offset-4 hover:underline">treed@reeddigitalgroup.com</a>
        </Panel>
      </div>
    </>
  );
}
