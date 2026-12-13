import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TypedHeader from "@/components/TypedHeader";
import ScrollReveal from "@/components/ScrollReveal";
import PageTransition from "@/components/PageTransition";
import GovernmentReadiness from "@/components/GovernmentReadiness";
import DeliveryOverview from "@/components/DeliveryOverview";

const GovernmentPage = () => {
  return (
    <PageTransition>
      <div className="marketing-site min-h-screen bg-background">
        <Header />
        <main className="pt-32 pb-24">
          <div className="container">
            <div className="max-w-3xl mx-auto">
              {/* Header */}
              <ScrollReveal>
                <div className="text-center mb-16">
                  <span className="section-label">Government</span>
                  <TypedHeader text="Government & Municipal" className="mt-4 mb-6" />
                  <p className="text-muted-foreground">
                    Professional digital solutions for government and municipal organizations.
                  </p>
                </div>
              </ScrollReveal>

              <GovernmentReadiness />

              <section className="mb-16" aria-labelledby="government-projects">
                <h2 id="government-projects" className="text-2xl font-medium mb-4">Digital delivery for public-facing organizations</h2>
                <p className="text-sm text-muted-foreground leading-relaxed mb-6">Discuss your agency's audience, service needs, and project requirements with Reed Digital Group LLC. We work with specialist partners to support larger projects and clearly define our role within each engagement.</p>
                <div className="grid sm:grid-cols-2 gap-6">
                  {[
                    ["Websites & information", "Clear public information, service pages, and professional digital content."],
                    ["Applications & workflows", "Web applications and business software aligned with operational needs."],
                    ["Design & communications", "Branding, graphics, and digital materials for public-facing communications."],
                    ["Ongoing support", "Website updates and maintenance with agreed responsibilities and response expectations."],
                  ].map(([title, description]) => (
                    <div key={title} className="border-t border-border pt-5">
                      <h3 className="font-medium mb-2">{title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mb-16 border border-border rounded-2xl p-6 md:p-8" aria-labelledby="procurement-heading">
                <h2 id="procurement-heading" className="text-2xl font-medium mb-4">Procurement & teaming inquiries</h2>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">For an RFP, municipal project, or teaming opportunity, share your organization, project objectives, anticipated timeline, and submission requirements. Our team can discuss project fit and the scope of RDG's contribution.</p>
                <p className="text-xs text-muted-foreground leading-relaxed mb-6">The identifiers above describe our business registration. They do not imply a government contract award, endorsement, or additional certification.</p>
                <a href="mailto:treed@reeddigitalgroup.com?subject=Government%20or%20Teaming%20Inquiry" className="inline-block border border-foreground rounded-full px-5 py-3 text-sm hover:bg-foreground hover:text-background transition-colors">Discuss a Government Project</a>
              </section>

              <DeliveryOverview />

              <section className="mb-16" aria-labelledby="accessibility-scope">
                <h2 id="accessibility-scope" className="text-2xl font-medium mb-4">Accessibility & acceptance requirements</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">Identify applicable Section 508 or WCAG requirements during scoping, including keyboard access, screen-reader review, testing, remediation, and documentation. Any compliance assessment must be tied to a defined standard, tested deliverables, and documented results—not a blanket guarantee.</p>
              </section>

              {/* Company Data */}
              <ScrollReveal delay={0.1}>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-16 text-center">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">State ID</p>
                    <p className="text-sm">W26278200</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">FEIN</p>
                    <p className="text-sm">39-3305308</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Status</p>
                    <p className="text-sm">Small Business</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Location</p>
                    <p className="text-sm">Brandywine, MD</p>
                  </div>
                </div>
              </ScrollReveal>

              {/* NAICS Codes */}
              <ScrollReveal delay={0.15}>
                <div className="mb-12">
                  <h3 className="text-sm text-muted-foreground uppercase tracking-wider mb-6 text-center">
                    NAICS Codes
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    {[
                      { code: "541511", desc: "Custom Computer Programming (Primary)" },
                      { code: "541512", desc: "Computer Systems Design" },
                      { code: "541519", desc: "Other Computer Related Services" },
                      { code: "541611", desc: "Admin. Management Consulting" },
                    ].map((item) => (
                      <div key={item.code} className="flex justify-between py-2 border-b border-border">
                        <span className="font-mono">{item.code}</span>
                        <span className="text-muted-foreground">{item.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </ScrollReveal>

              {/* Core Competencies */}
              <ScrollReveal delay={0.2}>
                <div className="mb-16">
                  <h3 className="text-sm text-muted-foreground uppercase tracking-wider mb-6 text-center">
                    Core Competencies
                  </h3>
                  <div className="flex flex-wrap justify-center gap-3">
                    {[
                      "Web Development",
                      "Mobile Apps",
                      "Cloud Solutions",
                      "UI/UX Design",
                      "508 Compliance",
                      "IT Consulting",
                    ].map((item) => (
                      <span key={item} className="rounded-full px-4 py-2 border border-border text-sm">
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </ScrollReveal>

              {/* CTA */}
              <ScrollReveal delay={0.25}>
                <div className="text-center">
                  <Link 
                    to="/capability-statement" 
                    className="inline-block border border-foreground rounded-full px-8 py-3 text-sm font-medium hover:bg-foreground hover:text-background transition-colors"
                  >
                    View Capability Statement
                  </Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    </PageTransition>
  );
};

export default GovernmentPage;