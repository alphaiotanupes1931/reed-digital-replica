import { useState } from "react";
import { motion } from "framer-motion";
import ScrollReveal from "@/components/ScrollReveal";

const clients = [
  {
    name: "USPS",
    display: "USPS",
    logoUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTPxDMkxxxlnOX0IY7lMNZImKViQz2B34TO1Q&s",
  },
  {
    name: "American Airlines",
    display: "American Airlines",
    logoUrl: "https://logos-world.net/wp-content/uploads/2020/11/American-Airlines-Logo.png",
  },
  {
    name: "Lincoln Financial",
    display: "Lincoln Financial",
    logoUrl: "https://mms.businesswire.com/media/20240606449533/en/398522/22/LFG-B-HORZ_202_K.jpg",
  },
  {
    name: "Palantir",
    display: "Palantir",
    logoUrl: "https://www.hpcwire.com/bigdatawire/wp-content/uploads/sites/2/2021/05/Palantir.png",
  },
  {
    name: "MITRE",
    display: "MITRE",
    logoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Mitre_Corporation_logo.svg/3840px-Mitre_Corporation_logo.svg.png",
  },
  {
    name: "University of Florida",
    display: "University of Florida",
    logoUrl: "https://upload.wikimedia.org/wikipedia/commons/e/e0/UF_Monogram.svg",
  },
  {
    name: "Morgan State University",
    display: "Morgan State University",
    logoUrl: "https://www.thecollegetour.com/wp-content/uploads/2023/08/FINAL-MSU_Web-Digital.jpg",
  },
  {
    name: "Park at 14th",
    display: "Park at 14th",
    logoUrl: "https://static1.squarespace.com/static/5924c6e02994cae0dea58596/t/593ec7703e00be288f81db77/1497286516804/The+Park+logo+v3Black.png?format=1000w",
  },
  {
    name: "gener8tor",
    display: "gener8tor",
    logoUrl: "https://images.squarespace-cdn.com/content/v1/60e4724ea746166606f95abb/f28c5930-9148-4833-8e72-647be9edde1a/gener8tor-secondary-fullcolor%402x.png",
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
      <div className="relative flex h-14 md:h-16 w-36 md:w-44 items-center justify-center">
        <img
          src={client.logoUrl}
          alt={client.name}
          className="relative z-[1] max-h-full max-w-full object-contain transition-opacity duration-300"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </div>
    </div>
  );
};

const TrustedBySection = () => {
  return (
    <section aria-label="Client relationships" className="py-16 md:py-20 border-b border-border overflow-hidden">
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
