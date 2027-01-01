import { useEffect } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";

export const HOME_OFFICE_101_DESCRIPTION = "Home Office 101 by Reed Digital Group keeps your clients, invoices, bills, income, receipts, and miles in one simple place. $20 a month with a 7 day free trial.";
const productUrl = "https://homeoffice101.com";

const perks = [
  ["10% off all design work", "Members save 10% on every Reed Digital Group service, including websites, apps, logos, business cards, and any other product or service we offer."],
  ["Your price never goes up", "Your $20 a month is locked in for as long as you stay a member. If the price ever rises for new members, yours stays $20."],
  ["Free Google Business Profile setup", "We set up your Google Business Profile for free, so local customers can find your business on Google and Maps."],
  ["A free design every year", "Stay a member for a full year and get one free design item, a logo refresh or a business card design, on us."],
  ["Priority help", "Members jump the line. You get help first, including first access to a personal tour with Terell, the founder."],
];

const features = [
  ["Clients and invoices", "Keep every client in one list and send clean invoices in a few taps."],
  ["Bills", "See what is due and when, before it sneaks up on you."],
  ["Income", "Know what came in this month and this year, at a glance."],
  ["Receipts", "Snap a photo and the receipt is saved and sorted."],
  ["Miles", "Log trips as you go and have the total ready at tax time."],
  ["Notes and planner", "Your day, your notes, and your to do list in the same place as your money."],
  ["Taxes, handled", "When tax time comes, everything your accountant needs is already organized."],
];

function TryButton({ children = "Try Home Office 101 free" }: { children?: string }) {
  return <Button asChild variant="ink" className="h-auto min-h-14 w-full whitespace-normal px-7 py-4 text-base sm:w-auto">
    <a href={productUrl}>{children}</a>
  </Button>;
}

export default function HomeOffice101() {
  // Keep other pages' descriptions intact when navigating away from this page.
  useEffect(() => {
    const existing = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const meta = existing ?? document.createElement("meta");
    const previous = meta.getAttribute("content");
    if (!existing) { meta.name = "description"; document.head.appendChild(meta); }
    meta.content = HOME_OFFICE_101_DESCRIPTION;
    return () => {
      if (!existing) meta.remove();
      else if (previous === null) meta.removeAttribute("content");
      else meta.content = previous;
    };
  }, []);

  return <div className="min-h-screen bg-background text-foreground">
    <Header />
    <main className="pb-24 pt-32 md:pt-40">
      <div className="container mx-auto max-w-4xl px-6">
        <section aria-labelledby="product-heading" className="pb-16 md:pb-24">
          <p className="mb-5 text-xs uppercase tracking-[0.3em] text-muted-foreground">A REED DIGITAL GROUP PRODUCT</p>
          <h1 id="product-heading" className="mb-6 max-w-3xl text-4xl font-medium leading-[1.08] tracking-tight md:text-6xl">Your whole business, in one simple place.</h1>
          <p className="mb-8 max-w-2xl text-lg leading-relaxed text-muted-foreground">Home Office 101 keeps your clients, invoices, bills, income, receipts, and miles together in one simple app, so you always know where your money stands.</p>
          <TryButton />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">7 days free, then $20 a month. Cancel anytime.</p>
        </section>

        <section aria-labelledby="paperwork-heading" className="border-t border-border py-12 md:py-16">
          <h2 id="paperwork-heading" className="mb-5 max-w-2xl text-2xl font-medium tracking-tight md:text-3xl">Running a business is hard enough. Your paperwork should not be.</h2>
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">Invoices in one app, bills in another, receipts in a shoebox, and tax time means digging through all of it. Home Office 101 puts the whole back office in one place, in plain words, with nothing complicated to learn.</p>
        </section>

        <section aria-labelledby="features-heading" className="pb-12 md:pb-16">
          <h2 id="features-heading" className="mb-8 text-2xl font-medium tracking-tight md:text-3xl">Everything your business runs on</h2>
          <dl>
            {features.map(([title, description], index) => <div key={title} className="grid gap-2 border-b border-border py-5 md:grid-cols-[1fr_1.3fr] md:gap-8">
              <dt className="flex items-baseline gap-4 text-lg font-medium"><span aria-hidden="true" className="text-xs font-normal text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>{title}</dt>
              <dd className="pl-8 text-base leading-relaxed text-muted-foreground md:pl-0">{description}</dd>
            </div>)}
          </dl>
        </section>

        <section aria-labelledby="intern-heading" className="grid items-center gap-8 border border-border rounded-2xl p-6 md:grid-cols-[240px_1fr] md:gap-12 md:p-10">
          <img src="https://homeoffice101.com/intern-email.png" alt="The Intern, Home Office 101's friendly helper" loading="lazy" className="mx-auto h-56 w-56 max-w-full object-contain" />
          <div>
            <h2 id="intern-heading" className="mb-4 text-2xl font-medium tracking-tight md:text-3xl">Meet the Intern.</h2>
            <p className="text-lg leading-relaxed text-muted-foreground">Every account comes with the Intern, a friendly helper who keeps your day in front of you and your business in order.</p>
          </div>
        </section>

        <section aria-labelledby="price-heading" className="py-16 md:py-20">
          <h2 id="price-heading" className="mb-5 text-2xl font-medium tracking-tight md:text-3xl">One simple price.</h2>
          <p className="mb-8 max-w-2xl text-lg leading-relaxed text-muted-foreground">$20 a month, every feature included. Start with 7 days free. No tiers to decode, and you can cancel anytime.</p>
          <TryButton />
        </section>

        <section aria-labelledby="perks-heading" className="border-t border-border py-12 md:py-16">
          <h2 id="perks-heading" className="mb-5 text-2xl font-medium tracking-tight md:text-3xl">Membership comes with perks.</h2>
          <p className="mb-8 max-w-2xl text-lg leading-relaxed text-muted-foreground">When you subscribe to Home Office 101, you are not just getting an app. You become a member of Reed Digital Group, and members get perks.</p>
          <dl className="mb-8">
            {perks.map(([title, description], index) => <div key={title} className="grid gap-2 border-b border-border py-5 md:grid-cols-[1fr_1.3fr] md:gap-8">
              <dt className="flex items-baseline gap-4 text-lg font-medium"><span aria-hidden="true" className="text-xs font-normal text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>{title}</dt>
              <dd className="pl-8 text-base leading-relaxed text-muted-foreground md:pl-0">{description}</dd>
            </div>)}
          </dl>
          <TryButton />
        </section>

        <section aria-labelledby="try-heading" className="border-t border-border pt-12 text-center md:pt-16">
          <h2 id="try-heading" className="mb-8 text-3xl font-medium tracking-tight md:text-4xl">Try it free for 7 days.</h2>
          <TryButton>Get Home Office 101</TryButton>
        </section>
      </div>
    </main>
    <Footer />
  </div>;
}