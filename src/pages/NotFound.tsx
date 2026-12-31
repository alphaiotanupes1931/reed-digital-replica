import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/use-page-title";
import { NOT_FOUND_TITLE } from "@/lib/page-titles";

const NotFound = () => {
  const { pathname } = useLocation();
  usePageTitle(NOT_FOUND_TITLE);

  useEffect(() => {
    console.warn("Page not found:", pathname);
    // The site answers every address, so this is what keeps a wrong one out of search results.
    const robots = document.querySelector('meta[name="robots"]');
    const was = robots?.getAttribute("content");
    robots?.setAttribute("content", "noindex");
    return () => { if (was) robots?.setAttribute("content", was); };
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex flex-1 items-center pb-24 pt-32">
        <div className="container mx-auto max-w-2xl px-6 text-center">
          <p className="mb-4 text-sm uppercase tracking-[0.2em] text-foreground/70">Page not found</p>
          <h1 className="text-balance text-4xl font-medium tracking-tight md:text-5xl">We can't find that page</h1>
          <p className="mx-auto mt-6 max-w-lg text-lg text-foreground/70">The link may be old, or the address may have a typing mistake. Pick where you want to go.</p>
          <div className="mx-auto mt-10 grid max-w-lg gap-3 sm:grid-cols-2">
            <Button variant="ink" className="h-14 text-lg" asChild><Link to="/">Go to the home page</Link></Button>
            <Button variant="soft" className="h-14 text-lg" asChild><Link to="/home-office">Go to Home Office</Link></Button>
          </div>
          <p className="mt-8 text-base text-foreground/70">Still stuck? <Link to="/contact" className="font-medium text-foreground underline underline-offset-4">Contact us</Link> and we will help.</p>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default NotFound;
