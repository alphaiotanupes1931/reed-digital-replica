import { Link } from "react-router-dom";
import { AuthHeader, useStillPage } from "@/components/home-office/AuthLayout";
import { Button } from "@/components/ui/button";
import kimoraPhoto from "@/assets/team/kimora-taylor.jpg";
import seydinaPhoto from "@/assets/team/seydina-salla.jpg";
import terellPhoto from "@/assets/team/terell-reed.jpg";
import jadenPhoto from "@/assets/team/jaden-koranteng.jpg";

const team = [
  {
    name:"Terell Reed",
    title:"Chief Executive Officer & Lead Backend Engineer",
    description:
"Terell is the visionary behind Reed Digital Group. As CEO, he drives the strategic direction of the company while architecting robust, scalable backend systems that power every project we deliver.",
    photo: terellPhoto,
  },
  {
    name:"Kimora Taylor",
    title:"Frontend Developer & UI/UX Designer",
    description:
"Kimora is the creative force behind every interface we build. With a sharp eye for design and deep expertise in frontend development, she crafts pixel-perfect, intuitive experiences that delight users and elevate brands.",
    photo: kimoraPhoto,
  },
  {
    name:"Jaden Koranteng",
    title:"Backend Developer",
    description:
"Jaden ensures every system runs smoothly and every feature is built to last. As a backend developer, he brings technical excellence and reliability to every project he touches.",
    photo: jadenPhoto,
  },
  {
    name:"Seydina Salla",
    title:"Director of Finance & Operations",
    description:
"Seydina oversees all financial operations and business strategy at RDG. His sharp analytical mind and meticulous attention to detail ensure that every engagement is structured for success, from proposal to final payment.",
    photo: seydinaPhoto,
  },
];

const InvoiceThankYou = () => {
  useStillPage();
  return (
    <div className="min-h-screen bg-background">
      <AuthHeader label="Payment complete" />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-12 md:pt-20">
        <h1 className="text-4xl font-medium tracking-tight md:text-5xl">Thank you</h1>
        <p className="mt-4 text-xl text-foreground/70">Your payment went through. We are glad to be working with you.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="ink" className="h-14 px-7 text-lg" asChild><Link to="/portal">See my invoices</Link></Button>
          <Button variant="soft" className="h-14 px-7 text-lg" asChild><Link to="/">Go to the home page</Link></Button>
        </div>

        <section className="mt-12 rounded-lg border border-border bg-card p-6 md:p-8">
          <h2 className="text-2xl font-medium tracking-tight">What happens next</h2>
          <p className="mt-3 text-lg">If this was your last payment, we will send you everything we made for your project within a week. That includes the source code, the designs and the instructions.</p>
          <p className="mt-3 text-lg">If you have more payments to make, we keep working and will be in touch.</p>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-card p-6 md:p-8">
          <h2 className="text-2xl font-medium tracking-tight">Know someone who needs us?</h2>
          <p className="mt-3 text-lg">Send them our way and you earn <span className="font-medium">15% of their project total</span>. Just ask them to mention your name.</p>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-medium tracking-tight md:text-3xl">The team behind your project</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {team.map((member) => (
              <article key={member.name} className="rounded-lg border border-border bg-card p-6">
                <img src={member.photo} alt={member.name} loading="lazy" className="h-24 w-24 rounded-md object-cover" />
                <h3 className="mt-4 text-xl font-medium">{member.name}</h3>
                <p className="mt-1 text-base text-brand-ink">{member.title}</p>
                <p className="mt-3 text-base leading-relaxed text-foreground/80">{member.description}</p>
              </article>
            ))}
          </div>
        </section>
        <p className="mt-12 text-lg text-foreground/70">Questions? Write to <a href="mailto:treed@reeddigitalgroup.com" className="break-words font-medium text-foreground underline underline-offset-4">treed@reeddigitalgroup.com</a></p>
      </main>
    </div>
  );
};

export default InvoiceThankYou;
