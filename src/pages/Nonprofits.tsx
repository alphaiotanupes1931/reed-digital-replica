import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PageTransition from "@/components/PageTransition";
import DeliveryOverview from "@/components/DeliveryOverview";

const Nonprofits = () => (
  <PageTransition>
    <div className="marketing-site min-h-screen bg-background">
      <Header />
      <main className="pt-32 pb-24">
        <div className="container max-w-4xl">
          <div className="max-w-3xl mb-16">
            <span className="section-label">Mission-Driven Organizations</span>
            <h1 className="text-4xl md:text-5xl font-medium tracking-tight mt-4 mb-6">Digital services that support your mission.</h1>
            <p className="text-muted-foreground leading-relaxed">Reed Digital Group LLC works with businesses, government, and mission-driven organizations on professional websites, applications, and digital communications. Start with the people you serve and the actions your website needs to make easier.</p>
          </div>
          <section className="mb-16" aria-labelledby="nonprofit-needs">
            <h2 id="nonprofit-needs" className="text-2xl font-medium mb-6">Plan around your community</h2>
            <div className="grid sm:grid-cols-2 gap-6">
              {[
                ["Clear information", "Help visitors understand your mission, programs, and ways to access resources."],
                ["Meaningful participation", "Define the pathways for supporters, volunteers, members, and event participants."],
                ["Consistent communications", "Bring your website, branding, and digital graphics into a coherent experience."],
                ["Sustainable upkeep", "Discuss staff editing needs, documentation, and maintenance before selecting a solution."],
              ].map(([title, description]) => (
                <div key={title} className="border-t border-border pt-5">
                  <h3 className="font-medium mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-8 leading-relaxed">Donation platforms, membership tools, CRM connections, accessibility requirements, and data handling are evaluated during scoping. Specific integrations and outcomes are agreed per project.</p>
          </section>
          <DeliveryOverview />
          <section className="border border-border rounded-2xl p-6 md:p-8">
            <h2 className="text-2xl font-medium mb-4">Tell us what your organization needs</h2>
            <p className="text-sm text-muted-foreground mb-6">Share your mission, audience, existing website, priorities, and timeline so we can discuss an appropriate scope.</p>
            <div className="flex flex-wrap gap-3">
              <Link to="/contact" className="border border-foreground rounded-full px-5 py-3 text-sm hover:bg-foreground hover:text-background transition-colors">Discuss a Nonprofit Project</Link>
              <Link to="/portfolio" className="border border-border rounded-full px-5 py-3 text-sm hover:border-foreground transition-colors">Explore Our Portfolio</Link>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  </PageTransition>
);

export default Nonprofits;