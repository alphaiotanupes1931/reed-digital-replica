import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/hooks/use-home-office";

const HO = "/home-office";
interface Guide { title: string; steps: string[]; to: string; label: string }
const GUIDES: { name: string; guides: Guide[] }[] = [
  { name: "Getting paid", guides: [
    { title: "Send an invoice", steps: ["Press Make an invoice.", "Choose your client, say what it is for, and type the price.", "Press Save invoice.", "Look it over, then press Email it to my client."], to: `${HO}/invoices/new`, label: "Make an invoice" },
    { title: "Tell a client the price first", steps: ["Press Make an estimate and fill in the boxes.", "Press Email it to my client. They can say yes or no.", "When they say yes, press Turn it into an invoice."], to: `${HO}/estimates/new`, label: "Make an estimate" },
    { title: "Get paid by someone who is late", steps: ["Open Invoices. Late ones are at the top.", "Press Send a reminder. We write the email for you.", "You can send one reminder a day for each invoice."], to: `${HO}/invoices`, label: "Go to Invoices" },
    { title: "Write down money a client paid", steps: ["Open the invoice and press They paid me.", "Choose All of it, or Part of it and type how much.", "Press Save payment. We keep track of what is left."], to: `${HO}/invoices`, label: "Go to Invoices" },
    { title: "Bill the same client every month", steps: ["Make an invoice as usual.", "Under How they pay, press Make a new one every month.", "Each month the next one waits for you. Look it over and send it."], to: `${HO}/invoices/new`, label: "Make an invoice" },
    { title: "Give a client their own page", steps: ["Open Clients and press the client's name.", "Press Email them the link.", "They can see their invoices and files, and write to you. You read it under Messages."], to: `${HO}/clients`, label: "Go to Clients" },
  ] },
  { name: "Bills and planning", guides: [
    { title: "Add a bill", steps: ["Home bills go in the Personal Bill Tracker. Work costs go in the Business one.", "Press Add a bill, then type who you pay and how much.", "Choose Every month if it comes back each month. You can add a photo of the bill too."], to: `${HO}/bills?add=out`, label: "Add a bill" },
    { title: "Mark a bill as paid", steps: ["Find the bill and tick the box that says Paid.", "Every new month starts with no ticks."], to: `${HO}/bills`, label: "Go to my bills" },
    { title: "Remember to do something", steps: ["Open the Daily Planner and type what you need to do.", "Choose how often, then press Add.", "Tick it when it is done. If it repeats, the next one shows up by itself."], to: `${HO}/planner`, label: "Go to my planner" },
    { title: "Make a list in a note", steps: ["Open a note, or write a new one.", "Press Add a checklist under it.", "Type each thing and press Add. Tick things off as you go."], to: `${HO}/notes`, label: "Go to Notes" },
  ] },
  { name: "Taxes and your account", guides: [
    { title: "Get ready for taxes", steps: ["Open Taxes and choose the year.", "Check Money earned, Money spent and Miles driven.", "Press Download to print, and give it to your accountant."], to: `${HO}/taxes`, label: "Go to Taxes" },
    { title: "Let my accountant see my records", steps: ["Open My Accountant and Bank.", "Press Make a link for my accountant and write down the passcode.", "Turn on Let my accountant see my records.", "Send them the link. Tell them the passcode on the phone."], to: `${HO}/accounting`, label: "Go there" },
    { title: "Change my name or logo on invoices", steps: ["Open Settings.", "Change your business name, logo, phone or address.", "Press Save my details. Every invoice uses the new ones."], to: `${HO}/settings`, label: "Go to Settings" },
  ] },
];

export default function HomeOfficeHelp() {
  const { isAccountant } = useAccount();
  const [open, setOpen] = useState("");
  return (
    <>
      <PageHeader title="Get Help" description="Press a job to see how it is done, or talk to a real person." />
      <div className="grid max-w-3xl gap-8">
        <Panel title="Talk to us" description="Tell us what you are stuck on. Call, or write and we will write back.">
          <div className="flex flex-wrap gap-3">
            <Button variant="ink" asChild><a href="tel:+13013324084">Call (301) 332-4084</a></Button>
            <Button variant="soft" asChild><a href="mailto:treed@reeddigitalgroup.com?subject=Home%20Office%20help">Email us for help</a></Button>
          </div>
          <p className="mt-4 break-words text-lg">treed@reeddigitalgroup.com</p>
        </Panel>
        {!isAccountant && GUIDES.map((g) => (
          <Panel key={g.name} flush title={g.name}>
            <ul className="divide-y divide-border border-t border-border">
              {g.guides.map((x) => (
                <li key={x.title}>
                  <h3><button type="button" aria-expanded={open === x.title} onClick={() => setOpen(open === x.title ? "" : x.title)} className="flex min-h-16 w-full items-center justify-between gap-4 px-5 py-4 text-left text-lg font-medium hover:bg-secondary md:px-7">{x.title}<span aria-hidden className="text-2xl font-normal">{open === x.title ? "−" : "+"}</span></button></h3>
                  {open === x.title && (
                    <div className="px-5 pb-6 md:px-7">
                      <ol className="mb-5 list-decimal space-y-2 pl-6 text-lg leading-relaxed">{x.steps.map((s) => <li key={s} className="pl-1">{s}</li>)}</ol>
                      <Button variant="soft" asChild><Link to={x.to}>{x.label}</Link></Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  );
}
