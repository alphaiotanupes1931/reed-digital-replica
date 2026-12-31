import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { HOME } from "@/components/home-office/nav";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ScrollReveal from "@/components/ScrollReveal";
import PageTransition from "@/components/PageTransition";

const features = [
  { t: "Notes & daily planner", d: "Capture every thought, plan the day, stay in motion." },
  { t: "Bills tracker", d: "See what's due, what's paid, what's coming next." },
  { t: "Send invoices, get paid", d: "Branded invoices, Stripe checkout, instant payouts." },
  { t: "Client portal", d: "One shared space for files, updates, and approvals." },
  { t: "Tax dashboard", d: "Income, expenses, mileage — organized all year." },
  { t: "Accountant access", d: "Share a clean snapshot with your accountant instantly." },
];

const solid = "inline-block text-center text-xs uppercase tracking-widest bg-foreground text-background rounded-full px-5 py-3 hover:bg-foreground/85 transition-colors";
const outline = "inline-block text-center text-xs uppercase tracking-widest border border-foreground/30 rounded-full px-5 py-3 hover:border-foreground transition-colors";

const HomeOfficeWelcome = () => {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      receivedAuthEvent = true;
      if (active) setSession(nextSession);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (active && !receivedAuthEvent) setSession(data.session);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  if (session === undefined) return (
    <main role="status" className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
      Loading Home Office…
    </main>
  );
  if (session) return <Navigate to={HOME} replace />;

  return (
  <PageTransition>
    <div className="min-h-screen bg-background">
      <Header />
      <main className="pt-32 pb-24">
        <div className="container mx-auto max-w-4xl px-6">
          <ScrollReveal>
            <p className="text-xs tracking-[0.3em] uppercase text-muted-foreground mb-4">For Your Business</p>
            <h1 className="text-4xl md:text-5xl font-medium tracking-tight mb-6">Home Office</h1>
            <p className="text-base md:text-lg text-muted-foreground max-w-2xl mb-16">
              Notes, bills, invoices, taxes, and a client portal, organized in one place.
            </p>
          </ScrollReveal>

          <section id="features" aria-label="What's included" className="mb-16">
            {features.map((f, index) => (
              <div
                key={f.t}
                className="group flex flex-col md:flex-row md:justify-between md:items-baseline py-5 border-b border-border hover:border-primary transition-colors duration-300"
              >
                <div className="flex items-baseline gap-4">
                  <span className="text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                  <h2 className="font-medium text-base md:text-lg group-hover:text-primary transition-colors">{f.t}</h2>
                </div>
                <p className="text-xs md:text-sm text-muted-foreground mt-1 md:mt-0 pl-8 md:pl-0 group-hover:text-foreground transition-colors">
                  {f.d}
                </p>
              </div>
            ))}
          </section>

          <ScrollReveal>
            <section id="pricing" className="border border-border p-6 md:p-8 mb-12 rounded-2xl">
              <p className="text-xs tracking-[0.3em] uppercase text-muted-foreground mb-3">One plan. One price.</p>
              <h2 className="text-2xl md:text-3xl font-medium tracking-tight mb-4">$20 / month</h2>
              <p className="text-sm md:text-base text-muted-foreground mb-6">7-day free trial. Cancel anytime.</p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link to="/home-office/login?mode=signup" className={solid}>Start free trial</Link>
                <Link to="/home-office/login" className={outline}>Log in</Link>
              </div>
            </section>
          </ScrollReveal>

          <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
            <Link to="/contact" className="hover:text-foreground transition-colors">Contact</Link>
            <Link to="/apps/legal/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link to="/apps/legal/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  </PageTransition>
  );
};

export default HomeOfficeWelcome;
