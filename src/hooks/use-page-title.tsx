import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { titleFor } from "@/lib/page-titles";

/** For a page whose name depends on what it shows. Nothing changes until there is a name. */
export function usePageTitle(title?: string | null) {
  useEffect(() => { if (title) document.title = title; }, [title]);
}

/** Names the browser tab on every address. Sits above the routes, so a page's own name is set after this one. */
export function PageTitles() {
  const { pathname } = useLocation();
  useEffect(() => { document.title = titleFor(pathname); }, [pathname]);
  return null;
}
