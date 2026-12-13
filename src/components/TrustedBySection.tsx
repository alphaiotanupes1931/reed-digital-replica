import { useState } from "react";
import { motion } from "framer-motion";
import ScrollReveal from "@/components/ScrollReveal";
import uspsLogo from "@/assets/client-usps.png.asset.json";
import americanLogo from "@/assets/client-american-airlines.png.asset.json";
import lincolnLogo from "@/assets/client-lincoln-financial.png.asset.json";
import palantirLogo from "@/assets/client-palantir-supplied.png.asset.json";
import mitreLogo from "@/assets/client-mitre.png.asset.json";
import floridaLogo from "@/assets/client-university-of-florida.svg.asset.json";
import morganLogo from "@/assets/client-morgan-state-university.png.asset.json";
import parkLogo from "@/assets/client-park-at-14th.png.asset.json";
import gener8torLogo from "@/assets/client-gener8tor.png.asset.json";

const clients = [
  {
    name: "USPS",
    display: "USPS",
    logoUrl: uspsLogo.url,
  },
  {
    name: "American Airlines",
    display: "American Airlines",
    logoUrl: americanLogo.url,
  },
  {
    name: "Lincoln Financial",
    display: "Lincoln Financial",
    logoUrl: lincolnLogo.url,
  },
  {
    name: "Palantir",
    display: "Palantir",
    logoUrl: palantirLogo.url,
  },
  {
    name: "MITRE",
    display: "MITRE",
    logoUrl: mitreLogo.url,
  },
  {
    name: "University of Florida",
    display: "University of Florida",
    logoUrl: floridaLogo.url,
  },
  {
    name: "Morgan State University",
    display: "Morgan State University",
    logoUrl: morganLogo.url,
  },
  {
    name: "Park at 14th",
    display: "Park at 14th",
    logoUrl: parkLogo.url,
  },
  {
    name: "gener8tor",
    display: "gener8tor",
    logoUrl: gener8torLogo.url,
  },
];

const LogoItem = ({ client }: { client: typeof clients[0] }) => {
  const [failed, setFailed] = useState(false);

  if (!client.logoUrl || failed) {
    return (
      <div className="flex shrink-0 items-center justify-center w-44 md:w-56 h-24 md:h-28 group">
        <span className="text-[10px] md:text-xs font-semibold text-center text-foreground transition-colors leading-snug whitespace-nowrap uppercase tracking-[0.08em]">
          {client.display}
        </span>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center justify-center w-44 md:w-56 h-24 md:h-28 group">
      <div className="relative flex h-16 w-36 md:w-44 items-center justify-center">
        <img
          src={client.logoUrl}
          alt={client.name}
          className="relative z-[1] h-10 md:h-12 w-full object-contain transition-opacity duration-300"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </div>
    </div>
  );
};

const TrustedBySection = () => {
  return (
    <section className="py-16 md:py-20 border-b border-border overflow-hidden">
      <div className="container">
        <ScrollReveal>
          <motion.p
            className="text-xs tracking-[0.3em] uppercase text-muted-foreground text-center mb-10"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
          >
            Companies We&apos;ve Done Work For
          </motion.p>
        </ScrollReveal>
      </div>

      <div className="relative mt-2">
        <div className="absolute left-0 top-0 bottom-0 w-16 md:w-32 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
        <div className="absolute right-0 top-0 bottom-0 w-16 md:w-32 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />

        <div className="flex animate-scroll-left items-center">
          {clients.map((client) => (
            <LogoItem key={`first-${client.name}`} client={client} />
          ))}
          {clients.map((client) => (
            <LogoItem key={`second-${client.name}`} client={client} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default TrustedBySection;
