import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ScrollReveal from "@/components/ScrollReveal";
import PageTransition from "@/components/PageTransition";
import MenuShowcase from "@/components/MenuShowcase";
import DeliveryOverview from "@/components/DeliveryOverview";

const services = [
  { title: "Websites", desc: "Professional, high-performance websites." },
  { title: "Online Stores", desc: "Secure, scalable e-commerce experiences." },
  { title: "Mobile Apps", desc: "Applications for iOS and Android." },
  { title: "Booking", desc: "Integrated scheduling available around the clock." },
  { title: "Business Software", desc: "Custom software aligned to your operations." },
  { title: "Graphic Design", desc: "Branding, logos, flyers, and social media graphics." },
  { title: "Digital Advertising", desc: "Online ads, social media advertising, and digital campaigns." },
  { title: "Cybersecurity", desc: "Cybersecurity guidance and protective solutions.", maintenance: true },
  { title: "Restaurant Menus", desc: "Digital and printed menus for your restaurant.", maintenance: true },
  { title: "Updates & Fixes", desc: "Ongoing maintenance, updates, and comprehensive repairs.", maintenance: true },
];

const Services = () => {
  return (
    <PageTransition>
      <div className="marketing-site min-h-screen bg-background">
        <Header />
        <main className="pt-32 pb-24">
          <div className="container mx-auto max-w-4xl px-6">
            <ScrollReveal>
              <p className="text-xs tracking-[0.3em] uppercase text-muted-foreground mb-4">
                What We Do
              </p>
              <h1 className="text-4xl md:text-5xl font-medium tracking-tight mb-6">
                Services
              </h1>
              <p className="text-base md:text-lg text-muted-foreground max-w-2xl mb-16">
                Professional digital services from initial deployment through ongoing support.
              </p>
            </ScrollReveal>

            <div className="mb-16">
              {services.map((service, index) => (
                <div key={service.title} className="group">
                  <div className="flex flex-col md:flex-row md:justify-between md:items-baseline py-5 border-b border-border hover:border-primary transition-colors duration-300">
                    <div className="flex items-baseline gap-4">
                      <span className="text-xs text-muted-foreground">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <span className="font-medium text-base md:text-lg group-hover:text-primary transition-colors">
                          {service.title}
                        </span>
                        {service.maintenance && (
                          <span className="ml-3 text-[10px] uppercase tracking-widest text-primary border border-primary/40 px-2 py-0.5">
                            Included in Maintenance
                          </span>
                        )}
                        {service.title === "Restaurant Menus" && (
                          <a
                            href="#menus"
                            className="ml-3 text-[10px] uppercase tracking-widest underline underline-offset-4 hover:text-primary"
                          >
                            See examples
                          </a>
                        )}
                      </div>
                    </div>

                    <span className="text-xs md:text-sm text-muted-foreground mt-1 md:mt-0 pl-8 md:pl-0 group-hover:text-foreground transition-colors">
                      {service.desc}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <MenuShowcase />

            <DeliveryOverview />

            <section className="mb-12 border-t border-border pt-8">
              <h2 className="text-2xl font-medium mb-4">Built around your organization</h2>
              <p className="text-sm text-muted-foreground leading-relaxed mb-5">Explore digital services for government and municipal organizations, nonprofits, and mission-driven teams. We define project responsibilities and collaborate with specialists where the scope calls for it.</p>
              <div className="flex flex-wrap gap-5 text-sm underline underline-offset-4">
                <Link to="/government">Government & Municipal</Link>
                <Link to="/nonprofits">Nonprofits & Mission-Driven Organizations</Link>
              </div>
            </section>


            <ScrollReveal>
              <div className="border border-border p-6 md:p-8 mb-12 rounded-2xl">
                <p className="text-xs tracking-[0.3em] uppercase text-muted-foreground mb-3">
                  Maintenance Plan
                </p>
                <h2 className="text-2xl md:text-3xl font-medium tracking-tight mb-4">
                  Maintenance includes cybersecurity, restaurant menus, and comprehensive updates and repairs.
                </h2>
                <p className="text-sm md:text-base text-muted-foreground mb-6">
                  A predictable monthly rate covers ongoing updates, security, menu changes, and repairs.
                </p>
                <Link
                  to="/pricing"
                  className="inline-block text-xs uppercase tracking-widest border border-foreground rounded-full px-5 py-3 hover:bg-foreground hover:text-background transition-colors"
                >
                  View Maintenance Plans
                </Link>
              </div>
            </ScrollReveal>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/contact"
                className="inline-block text-xs uppercase tracking-widest bg-foreground text-background rounded-full px-5 py-3 hover:bg-foreground/85 transition-colors"
              >
                Start a Project
              </Link>
              <Link
                to="/portfolio"
                className="inline-block text-xs uppercase tracking-widest border border-foreground/30 rounded-full px-5 py-3 hover:border-foreground transition-colors"
              >
                See Our Work
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    </PageTransition>
  );
};

export default Services;