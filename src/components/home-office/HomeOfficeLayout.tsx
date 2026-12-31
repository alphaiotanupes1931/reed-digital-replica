import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { MotionGlobalConfig } from "framer-motion";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/rdg-header-logo.png";
import Header from "@/components/Header";
import { ACCOUNTANT_NAV, HOME, isAt, OWNER_NAV } from "@/components/home-office/nav";
import { Account, AccountContext, fetchProfile, must } from "@/hooks/use-home-office";
import { todayISO } from "@/lib/home-office";
import { ConfirmProvider, ErrorState, ListSkeleton } from "@/components/home-office/ui";
import PageErrorBoundary from "@/components/home-office/PageErrorBoundary";
import GlobalSearch from "@/components/home-office/GlobalSearch";
import NotificationBell from "@/components/NotificationBell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuItem,
  SidebarProvider, useSidebar,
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
            <SidebarGroup key={g.label} className="px-0 py-1.5">
              <SidebarGroupLabel className="h-8 px-3 text-base font-normal text-foreground/70">{g.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {g.items.map(([label, to]) => {
                    const active = isAt(pathname, to);
                    return (
                      <SidebarMenuItem key={to}>
                        <NavLink to={to} end={to === HOME} onClick={() => setOpenMobile(false)}
                          className={cn("relative flex min-h-12 items-center rounded-md px-3 text-lg font-medium leading-tight focus-visible:outline-offset-[-2px]",
                            active ? "bg-primary/15" : "hover:bg-border/60")}>
                          {active && <span aria-hidden className="absolute inset-y-2 left-0 w-1 bg-primary" />}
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
      <SidebarFooter className="gap-3 border-t border-sidebar-border px-5 py-4">
        <p className="truncate text-base text-foreground/70">Signed in as {account.displayName}</p>
        <Button variant="soft" onClick={account.signOut}>Sign out</Button>
      </SidebarFooter>
    </Sidebar>
  );
}

/** The menu is always on screen on a computer; this brings it up on a phone, or back if it was hidden. */
function MenuButton() {
  const { isMobile, state, toggleSidebar } = useSidebar();
  if (!isMobile && state === "expanded") return null;
  return <Button variant="ink" aria-label="Home Office menu" onClick={toggleSidebar}>Menu</Button>;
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

/** Monthly invoices are made when their day comes and the Home Office is opened. They wait there until they are sent. */
function useRepeatInvoices({ userId, isAccountant }: Account) {
  const qc = useQueryClient();
  const today = todayISO();
  useEffect(() => {
    if (isAccountant) return;
    must(supabase.rpc("make_repeat_invoices", { _today: today }))
      .then((made) => { if (made) qc.invalidateQueries({ queryKey: ["ho", userId] }); })
      .catch((e) => console.warn("Monthly invoices will be made next time:", e.message));
  }, [userId, isAccountant, today, qc]);
}

function Shell({ account }: { account: Account }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();
  useTaxSeasonNotice(account);
  useRepeatInvoices(account);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !account.isAccountant) { e.preventDefault(); setSearchOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [account.isAccountant]);

  useEffect(() => {
    window.scrollTo(0, 0);
    const items = [...OWNER_NAV, ...ACCOUNTANT_NAV].flatMap((g) => g.items);
    const current = items.find(([, to]) => isAt(pathname, to));
    document.title = `${current?.[0] ?? "Home Office"} | Reed Digital Group`;
  }, [pathname]);

  return (
    <SidebarProvider className="flex-col pt-[68px] md:pt-20" style={{ "--sidebar-width": "17.5rem" } as React.CSSProperties}>
      <Header />
      <div className="flex w-full flex-1 md:[&>[data-state]>div:first-child]:h-0">
        <AppSidebar account={account} />
        <div className="min-w-0 flex-1">
          <div role="group" aria-label="Home Office controls" className="flex items-center gap-2 border-b border-border px-4 py-3 sm:px-6 md:px-8">
            <MenuButton />
            {!account.isAccountant && <Button variant="soft" className="px-4" onClick={() => setSearchOpen(true)}><Search aria-hidden />Search</Button>}
            <div className="ml-auto flex items-center gap-1 md:gap-2">
              <NotificationBell />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="soft" className="hidden sm:inline-flex">My account</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 rounded-sm py-2 shadow-lg">
                  <p className="truncate px-3 py-2 text-base text-foreground/70">{account.email}</p>
                  <DropdownMenuItem asChild className="px-3 py-3 text-lg focus:bg-secondary focus:text-foreground focus-visible:outline-none"><Link to={`${HOME}/settings`}>Settings</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild className="px-3 py-3 text-lg focus:bg-secondary focus:text-foreground focus-visible:outline-none"><Link to="/">Reed Digital Group website</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="px-3 py-3 text-lg focus:bg-secondary focus:text-foreground focus-visible:outline-none" onSelect={account.signOut}>Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <main key={pathname} className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-24 pt-8 sm:px-6 md:px-8 md:pt-10">
            <PageErrorBoundary><Suspense fallback={<ListSkeleton />}><Outlet /></Suspense></PageErrorBoundary>
          </main>
        </div>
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
    // The site header's own menus are moved by script, which the style rule in index.css can't stop.
    MotionGlobalConfig.skipAnimations = true;
    const title = document.title;
    return () => { document.body.classList.remove("home-office-shell"); MotionGlobalConfig.skipAnimations = false; document.title = title; };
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
