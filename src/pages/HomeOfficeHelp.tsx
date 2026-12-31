import { Link } from "react-router-dom";
import { PageHeader, Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/hooks/use-home-office";

const GUIDES = [
  ["How do I send an invoice?", "Make the invoice, then press “Email this invoice”. Your client does not need to sign up for anything.", "/home-office/invoices/new", "Make an invoice"],
  ["How do I mark a bill as paid?", "Tick the box that says “Paid” under the bill. Every new month starts with no ticks.", "/home-office/bills", "Go to my bills"],
  ["Where does business money go?", "Money from clients and business costs go in the Business Bill Tracker. Your home bills stay in the Personal one.", "/home-office/business", "Go to business money"],
  ["How do I change my name or logo on invoices?", "Your business name, logo, address and phone number are in Settings.", "/home-office/settings", "Go to Settings"],
];

export default function HomeOfficeHelp() {
  const { isAccountant } = useAccount();
  return (
    <>
      <PageHeader title="Get Help" description="Quick answers, or write to a real person." />
      <div className="grid max-w-3xl gap-8">
        <Panel title="Ask us anything" description="Tell us what you are stuck on and we will write back.">
          <Button variant="ink" asChild><a href="mailto:treed@reeddigitalgroup.com?subject=Home%20Office%20help">Email us for help</a></Button>
          <p className="mt-4 break-words text-lg">treed@reeddigitalgroup.com</p>
        </Panel>
        {!isAccountant && (
          <Panel flush title="Common questions">
            <ul className="divide-y divide-border">
              {GUIDES.map(([title, body, to, label]) => (
                <li key={to} className="px-5 py-6 md:px-7">
                  <h3 className="text-lg font-medium tracking-tight">{title}</h3>
                  <p className="mb-4 mt-1 text-lg leading-relaxed text-foreground/70">{body}</p>
                  <Button variant="soft" asChild><Link to={to}>{label}</Link></Button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
