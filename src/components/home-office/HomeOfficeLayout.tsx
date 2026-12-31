import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/rdg-header-logo.png";
import BrandLockup from "@/components/BrandLockup";
import { ACCOUNTANT_NAV, HOME, OWNER_NAV } from "@/components/home-office/nav";
import { Account, AccountContext, fetchProfile, must } from "@/hooks/use-home-office";
import { todayISO } from "@/lib/home-office";
import { ConfirmProvider, ErrorState, ListSkeleton } from "@/components/home-office/ui";
import GlobalSearch from "@/components/home-office/GlobalSearch";
import NotificationBell from "@/components/NotificationBell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuItem,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/** Accounts that skip onboarding and the subscription step. */
const OWNER_EMAILS = ["terellebony@gmail.com", "kimorataylor294@gmail.com"];
const homeOf = (account: Account) => (account.isAccountant ? `${HOME}/accountant` : HOME);

function AppSidebar({ account }: { account: Account }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { pathname } = useLocation();
  const groups = account.isAccountant ? ACCOUNTANT_NAV : OWNER_NAV;
  return (
    <Sidebar className="md:top-20 md:h-[calc(100svh-5rem)]">
      {isMobile && (
        <SidebarHeader className="border-b border-border p-5">
          <Link to={homeOf(account)} onClick={() => setOpenMobile(false)} className="self-start">
            <img src={logo} alt="Reed Digital Group" className="h-7 w-auto" />
          </Link>
        </SidebarHeader>
      )}
      <SidebarContent className="px-3 pt-4">
        <nav aria-label="Home Office">
          {groups.map((g) => (
            <SidebarGroup key={g.label} className="px-0 py-2">
              <SidebarGroupLabel className="h-8 px-3 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">{g.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {g.items.map(([label, to]) => {
                    const active = to === HOME ? pathname === HOME : pathname === to || pathname.startsWith(`${to}/`);
                    return (
                      <SidebarMenuItem key={to}>
                        <NavLink to={to} end={to === HOME} onClick={() => setOpenMobile(false)}
                          className={cn("relative flex h-10 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-offset-[-2px]",
                            active ? "bg-primary/5 text-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground")}>
                          {active && <span aria-hidden className="absolute inset-y-2.5 left-0 w-0.5 bg-primary" />}
                          {label}
                        </NavLink>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{account.displayName}</p>
            <p className="truncate text-xs text-muted-foreground">{account.email}</p>
          </div>
          <button type="button" onClick={account.signOut} className="shrink-0 text-[13px] text-muted-foreground transition-colors hover:text-foreground">Sign out</button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

/** Once a year, from a week before the April 15 deadline. */
function useTaxSeasonNotice({ userId, profile, isAccountant }: Account) {
  const qc = useQueryClient();
  const done = useRef(false);
  useEffect(() => {
    const today = todayISO(), year = Number(today.slice(0, 4));
    if (done.current || isAccountant || !profile || today < `${year}-04-08` || today > `${year}-04-15` || profile.tax_season_notified_year === year) return;
    done.current = true;
    (async () => {
      const claimed = await must(supabase.from("profiles").update({ tax_season_notified_year: year }).eq("user_id", userId)
        .or(`tax_season_notified_year.is.null,tax_season_notified_year.lt.${year}`).select("user_id"));
      if (!claimed?.length) return;
      await must(supabase.from("system_notifications").insert({ user_id: userId, kind: "tax_season", title: "Taxes are due April 15", body: "Make sure your income, expenses and W-2 forms are up to date.", cta_url: `${HOME}/taxes` }));
      await qc.invalidateQueries({ queryKey: ["ho", userId, "notifications"] });
    })().catch((e) => console.warn("Tax reminder not added:", e.message));
  }, [userId, profile, isAccountant, qc]);
}

function Shell({ account }: { account: Account }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { pathname } = useLocation();
  useTaxSeasonNotice(account);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !account.isAccountant) { e.preventDefault(); setSearchOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [account.isAccountant]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const items = [...OWNER_NAV, ...ACCOUNTANT_NAV].flatMap((g) => g.items);
    const current = items.filter(([, to]) => pathname === to || pathname.startsWith(`${to}/`)).sort((a, b) => b[1].length - a[1].length)[0];
    document.title = `${current?.[0] ?? "Home Office"} | Reed Digital Group`;
  }, [pathname]);

  const initials = account.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <SidebarProvider className="flex-col" style={{ "--sidebar-width": "15.5rem" } as React.CSSProperties}>
      {/* Same height, background and scroll behavior as the site header. */}
      <header className={cn("sticky top-0 z-30 flex h-[60px] items-center gap-2 px-4 transition-all duration-300 md:h-20 md:gap-4 md:px-6", isScrolled ? "bg-background/95 shadow-sm backdrop-blur-sm" : "bg-background")}>
        <SidebarTrigger className="h-9 w-9 shrink-0 text-muted-foreground hover:bg-secondary hover:text-foreground" />
        <BrandLockup to={homeOf(account)} />
        <div className="ml-auto flex items-center gap-1 md:gap-2">
          {!account.isAccountant && (
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search"
              className="flex h-9 min-w-0 items-center gap-2.5 rounded-md border border-input bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:border-foreground hover:text-foreground lg:w-64">
              <Search className="h-4 w-4 shrink-0" aria-hidden />
              <span className="hidden truncate lg:inline">Search</span>
              <kbd className="ml-auto hidden font-sans text-xs lg:inline">Ctrl K</kbd>
            </button>
          )}
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="quiet" className="h-10 gap-2.5 pl-1.5 pr-1.5 text-foreground lg:pr-3" aria-label={`Account menu for ${account.displayName}`}>
                <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">{initials}</span>
                <span className="hidden max-w-[12rem] truncate lg:inline">{account.displayName}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-sm py-2 shadow-lg">
              <p className="truncate px-3 py-2 text-xs text-muted-foreground">{account.email}</p>
              <DropdownMenuItem asChild className="px-3 py-2 focus:bg-secondary focus:text-foreground focus-visible:outline-none"><Link to={`${HOME}/settings`}>Settings</Link></DropdownMenuItem>
              <DropdownMenuItem asChild className="px-3 py-2 focus:bg-secondary focus:text-foreground focus-visible:outline-none"><Link to="/">Reed Digital Group site</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="px-3 py-2 focus:bg-secondary focus:text-foreground focus-visible:outline-none" onSelect={account.signOut}>Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className="flex w-full flex-1 md:[&>[data-state]>div:first-child]:h-0">
        <AppSidebar account={account} />
        <main key={pathname} className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-20 pt-8 duration-300 animate-in fade-in slide-in-from-bottom-1 sm:px-6 md:px-8 md:pt-10">
          <Suspense fallback={<ListSkeleton />}><Outlet /></Suspense>
        </main>
      </div>
      {!account.isAccountant && <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />}
    </SidebarProvider>
  );
}

const ShellSkeleton = () => (
  <div role="status" aria-label="Opening your Home Office" className="flex min-h-screen bg-background">
    <div className="hidden w-[15.5rem] border-r border-border bg-card p-6 md:block">
      <Skeleton className="h-9 w-36" />
      <div className="mt-10 space-y-5">{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-4 w-28" />)}</div>
    </div>
    <div className="mx-auto w-full max-w-6xl px-6 pt-28">
      <Skeleton className="h-9 w-64" />
      <div className="mt-10 grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-lg" />)}</div>
    </div>
  </div>
);

export default function HomeOfficeLayout() {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    document.body.classList.add("home-office-shell");
    const title = document.title;
    return () => { document.body.classList.remove("home-office-shell"); document.title = title; };
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email ?? "";
  const isOwner = OWNER_EMAILS.includes(email.toLowerCase());
  const account = useQuery({
    queryKey: ["account", userId],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const profile = await fetchProfile(userId!);
      if (isOwner || profile?.account_type === "accountant" || !profile?.onboarded || !profile.recovery_setup_complete) return { profile, subscribed: true };
      const { data, error } = await supabase.functions.invoke("ho-check-subscription");
      return { profile, subscribed: error ? !!profile.subscribed : !!data?.subscribed };
    },
  });

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
    qc.clear();
    window.location.replace("/home-office/login");
  }, [qc]);

  const profile = account.data?.profile ?? null;
  const value = useMemo<Account | null>(
    () => userId ? {
      userId, email, profile, signOut, isAccountant: profile?.account_type === "accountant",
      displayName: profile?.full_name || profile?.business_name || email.split("@")[0] || "Account",
    } : null,
    [userId, email, profile, signOut],
  );

  if (session === null) return <Navigate to={pathname === HOME ? "/home-office/welcome" : "/home-office/login"} replace />;
  if (account.isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <ErrorState error={account.error} retry={() => account.refetch()} />
        <Button variant="quiet" onClick={signOut}>Sign out</Button>
      </div>
    );
  }
  if (!value || !account.data) return <ShellSkeleton />;

  if (value.isAccountant) {
    if (![`${HOME}/accountant`, `${HOME}/settings`, `${HOME}/help`].includes(pathname)) return <Navigate to={`${HOME}/accountant`} replace />;
  } else {
    if (!isOwner) {
      if (!profile?.onboarded) return <Navigate to={`${HOME}/onboarding`} replace />;
      if (!profile.recovery_setup_complete) return <Navigate to={`${HOME}/recovery-setup`} replace />;
      if (!account.data.subscribed) return <Navigate to={`${HOME}/onboarding?step=paywall`} replace />;
    }
    if (pathname === `${HOME}/accountant`) return <Navigate to={HOME} replace />;
  }

  return (
    <AccountContext.Provider value={value}>
      <ConfirmProvider><Shell account={value} /></ConfirmProvider>
    </AccountContext.Provider>
  );
}
