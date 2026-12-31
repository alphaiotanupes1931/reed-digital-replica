import { useEffect } from "react";

export const LINK_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pages a client opens from a private link: plain and still like the Home Office, kept out of search engines, named after the sender. */
export function usePublicPage(title: string) {
  useEffect(() => {
    document.body.classList.add("home-office-shell");
    const robots = document.querySelector('meta[name="robots"]');
    const [was, before] = [robots?.getAttribute("content"), document.title];
    robots?.setAttribute("content", "noindex");
    // The page's address is its key, so it is never passed on to another site.
    const referrer = document.head.appendChild(Object.assign(document.createElement("meta"), { name: "referrer", content: "no-referrer" }));
    return () => { document.body.classList.remove("home-office-shell"); referrer.remove(); document.title = before; if (was) robots?.setAttribute("content", was); };
  }, []);
  useEffect(() => { document.title = title; }, [title]);
}
