import { useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";

const HeroSection = () => {
  const reducedMotion = useReducedMotion();

  return (
    <section className="rdg-hero relative flex items-center overflow-hidden border-b border-border">
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-background">
        {!reducedMotion && <div className="hidden md:block absolute inset-0">
          <iframe
            src="https://www.youtube.com/embed/B8jgJo4yrCk?autoplay=1&mute=1&loop=1&playlist=B8jgJo4yrCk&controls=0&showinfo=0&rel=0&modestbranding=1&playsinline=1&vq=hd1080"
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[200%] h-[200%] min-w-full min-h-full"
            allow="autoplay; encrypted-media"
            allowFullScreen
            title="Background video"
          />
          <div className="absolute inset-0 bg-background/90" />
        </div>}
      </div>

      <div className="container relative z-10">
        <div className="max-w-4xl py-24 md:py-32">
          <p className="text-xs tracking-[0.2em] uppercase text-primary mb-8">
            Digital Solutions for Business & Government
          </p>
          
          <h1 className="rdg-hero-title font-semibold tracking-tight mb-8">
            We build<br /><span className="text-primary">digital solutions.</span>
          </h1>

          <p className="text-sm md:text-base leading-relaxed text-muted-foreground max-w-2xl mb-6">
            Reed Digital Group delivers professional websites, applications, and digital services for businesses, government, and mission-driven organizations, built to a high standard.
          </p>

          <p className="text-xs tracking-[0.16em] uppercase text-muted-foreground mb-10">
            Build once. Grow forever.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <Link 
              to="/contact"
              className="inline-flex items-center justify-center gap-2 bg-brand text-brand-foreground rounded-full px-8 py-4 text-sm font-medium hover:bg-brand/90 transition-colors"
            >
              Start Your Project
            </Link>
            <Link 
              to="/portfolio"
              className="inline-flex items-center justify-center gap-2 border border-border rounded-full px-8 py-4 text-sm font-medium hover:bg-secondary transition-colors"
            >
              View Our Work
            </Link>
            <Link
              to="/pricing"
              className="inline-flex items-center justify-center gap-2 border border-border rounded-full px-8 py-4 text-sm font-medium hover:bg-secondary transition-colors"
            >
              See Prices
            </Link>
          </div>
        </div>
      </div>

    </section>
  );
};

export default HeroSection;
