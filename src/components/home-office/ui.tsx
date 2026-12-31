import { createContext, ReactNode, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { friendlyError, InvoiceStatus } from "@/lib/home-office";
import { sectionOf } from "@/components/home-office/nav";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const inputCls =
  "h-12 w-full min-w-0 rounded-md border border-foreground/30 bg-background px-3.5 text-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:border-foreground focus-visible:ring-1 focus-visible:ring-ring aria-[invalid=true]:border-destructive disabled:opacity-60";
export const areaCls = cn(inputCls, "h-auto min-h-24 resize-y py-3 leading-relaxed");
/** A large tick box that turns green when it is on. */
export const tickCls = "relative after:absolute after:-inset-2.5 after:content-[''] h-7 w-7 rounded-md border-2 border-foreground/50 data-[state=checked]:border-success data-[state=checked]:bg-success data-[state=checked]:text-background [&_svg]:h-5 [&_svg]:w-5";

export function PageHeader({ title, description, back, actions }: { title: ReactNode; description?: ReactNode; back?: { to: string; label: string }; actions?: ReactNode }) {
  const { pathname } = useLocation();
  const eyebrow = "mb-3 text-sm uppercase tracking-[0.2em] text-foreground/70";
  return (
    <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back ? (
          <Link to={back.to} className="mb-4 flex min-h-11 w-fit items-center text-lg font-medium underline underline-offset-4">
            <span aria-hidden className="mr-2">‹</span>Back to {back.label}
          </Link>
        ) : <p className={eyebrow}>{sectionOf(pathname)}</p>}
        <h1 className="break-words text-3xl font-medium leading-tight tracking-tight md:text-4xl">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-lg text-foreground/70">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}

export function Panel({ title, description, action, children, className, flush }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-lg border border-border bg-card", className)}>
      {(title || action) && (
        <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-6 md:px-7", flush && "border-b border-border pb-5")}>
          <div className="min-w-0">
            {title && <h2 className="text-xl font-medium tracking-tight">{title}</h2>}
            {description && <p className="mt-1.5 text-base leading-relaxed text-foreground/70">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5 md:p-7"}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, detail, tone, to }: { label: string; value: ReactNode; detail?: ReactNode; tone?: "good" | "bad"; to?: string }) {
  const body = (
    <>
      <p className="text-base text-foreground/70">{label}</p>
      <p className={cn("mt-2 whitespace-nowrap font-display text-[clamp(18px,15.5cqi,32px)] font-medium leading-none tracking-tight tabular-nums", tone === "good" && "text-success", tone === "bad" && "text-destructive")}>{value}</p>
      {detail && <p className="mt-3 text-base leading-snug text-foreground/70">{detail}</p>}
    </>
  );
  const cls = "block min-w-0 rounded-lg border border-border bg-card p-6 [container-type:inline-size]";
  return to ? <Link to={to} className={cn(cls, "hover:border-foreground")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <p className="font-display text-xl font-medium tracking-tight">{title}</p>
      <p className="mt-2 max-w-md text-base leading-relaxed text-foreground/70">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
      <p className="font-display text-xl font-medium tracking-tight">This didn't open</p>
      <p className="mt-2 max-w-md text-base text-foreground/70">{friendlyError(error)}</p>
      {retry && <Button variant="soft" className="mt-6" onClick={retry}>Try again</Button>}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y divide-border/70">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-6 px-5 py-5 md:px-6">
          <div className="flex-1 space-y-2.5"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

/** A whole page on its way: its heading, then its first box. */
export const PageSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <>
    <div aria-hidden className="mb-8"><Skeleton className="h-4 w-28" /><Skeleton className="mt-5 h-9 w-64 max-w-full" /><Skeleton className="mt-4 h-5 w-80 max-w-full" /></div>
    <Panel flush><ListSkeleton rows={rows} /></Panel>
  </>
);

const PILL: Record<InvoiceStatus, [string, string]> = {
  draft: ["Not sent", "border-foreground/30 text-foreground/70"],
  sent: ["Sent", "border-primary/40 text-brand-ink"],
  part: ["Part paid", "border-primary/40 text-brand-ink"],
  overdue: ["Late", "border-destructive/40 text-destructive"],
  paid: ["Paid", "border-success/40 text-success"],
  archived: ["Put away", "border-foreground/30 text-foreground/70"],
};
const pillCls = "inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-1 font-sans text-base font-medium leading-5 tracking-normal";
export const StatusPill = ({ status }: { status: InvoiceStatus }) => <span className={cn(pillCls, PILL[status][1])}>{PILL[status][0]}</span>;
export type EstimateState = "draft" | "sent" | "accepted" | "declined" | "invoiced" | "expired";
const ESTIMATE_PILL: Record<EstimateState, [string, string]> = {
  draft: PILL.draft, sent: ["Waiting for an answer", PILL.sent[1]], accepted: ["They said yes", PILL.paid[1]], declined: ["They said no", PILL.overdue[1]],
  invoiced: ["Now an invoice", PILL.paid[1]], expired: ["Ran out", PILL.archived[1]],
};
export const EstimatePill = ({ state }: { state: EstimateState }) => <span className={cn(pillCls, ESTIMATE_PILL[state][1])}>{ESTIMATE_PILL[state][0]}</span>;

/** Label, control and inline message. The control receives the id and error wiring. */
export function Field({ label, error, hint, optional, className, children }: {
  label: string; error?: string; hint?: ReactNode; optional?: boolean; className?: string;
  children: (p: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-2 block text-base font-medium">
        {label}{optional && <span className="font-normal text-foreground/70"> (optional)</span>}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn("mt-2 text-base leading-snug", error ? "text-destructive" : "text-foreground/70")}>{note}</p>}
    </div>
  );
}

export function Choice({ value, onChange, options, placeholder, id, className, ...aria }: {
  value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]; placeholder?: string; id?: string; className?: string; "aria-label"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string;
}) {
  // When the list and the value change together, the hidden form control reports "" for a moment.
  // An empty choice is never real, and an empty item stops the whole page from drawing.
  return (
    <Select value={value} onValueChange={(v) => { if (v) onChange(v); }}>
      <SelectTrigger id={id} className={cn(inputCls, "text-left focus:ring-0 focus:ring-offset-0", className)} {...aria}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {options.map((o) => {
          const opt = typeof o === "string" ? { value: o, label: o } : o;
          return <SelectItem key={opt.value} value={opt.value} className="py-3 text-lg focus:bg-secondary focus:text-foreground">{opt.label}</SelectItem>;
        })}
      </SelectContent>
    </Select>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: NoInfer<T>) => void; options: { value: NoInfer<T>; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
            className={cn("h-12 whitespace-nowrap rounded-md border px-5 text-base", value === o.value ? "border-foreground bg-foreground text-background" : "border-foreground/30 bg-background hover:border-foreground")}>
            {o.label}
          </button>
        ))}
    </div>
  );
}

/** A choice that is on or off, for picking any that fit. */
export const Pick = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn("h-12 rounded-md border px-4 text-base", on ? "border-foreground bg-foreground text-background" : "border-foreground/30 hover:border-foreground")}>{children}</button>
);

/** Keeps rarely used boxes out of the way until they're asked for, and opens when one needs fixing. */
export function More({ label = "More choices", force, start, className, children }: { label?: string; force?: boolean; start?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(!!start);
  const shown = open || !!force;
  return (
    <div className={className}>
      <button type="button" aria-expanded={shown} onClick={() => setOpen(!shown)} className="min-h-12 text-base font-medium underline underline-offset-4">{shown ? "Show fewer choices" : label}</button>
      {shown && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Stepper({ label, onPrev, onNext, nextDisabled, unit }: { label: ReactNode; onPrev: () => void; onNext: () => void; nextDisabled?: boolean; unit: string }) {
  const cls = "w-12 px-0 sm:w-auto sm:px-5";
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="soft" className={cls} aria-label={`Previous ${unit}`} onClick={onPrev}><span aria-hidden>‹</span><span className="hidden sm:inline">Back</span></Button>
      <span className="min-w-[9.5rem] text-center text-lg font-medium tabular-nums">{label}</span>
      <Button type="button" variant="soft" className={cls} aria-label={`Next ${unit}`} disabled={nextDisabled} onClick={onNext}><span className="hidden sm:inline">Next</span><span aria-hidden>›</span></Button>
    </div>
  );
}

export function FormDialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[92svh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg bg-card p-6 shadow-lg md:p-8", wide ? "max-w-2xl" : "max-w-xl")}>
        <DialogHeader className="text-left">
          <DialogTitle className="text-2xl font-medium tracking-tight">{title}</DialogTitle>
          <DialogDescription className="text-base text-foreground/70">{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

// ── Confirmation ─────────────────────────────────────────────────────────
interface Ask { title: string; body: string; confirm: string }
const ConfirmContext = createContext<(a: Ask) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<(v: boolean) => void>();
  const confirm = useCallback((a: Ask) => {
    setAsk(a);
    setOpen(true);
    return new Promise<boolean>((resolve) => { resolver.current = resolve; });
  }, []);
  const answer = (v: boolean) => { resolver.current?.(v); resolver.current = undefined; setOpen(false); };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={open} onOpenChange={(o) => { if (!o) answer(false); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg bg-card p-7 shadow-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-medium tracking-tight">{ask?.title}</AlertDialogTitle>
            <AlertDialogDescription className="text-base leading-relaxed text-foreground/80">{ask?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="h-12 rounded-full px-5 text-base border-foreground/30 hover:border-foreground hover:bg-background hover:text-foreground">Cancel</AlertDialogCancel>
            <AlertDialogAction className="h-12 rounded-full px-5 text-base bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => answer(true)}>{ask?.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
}

/** Asks before the browser tab closes, and before leaving the page inside the app, while edits are unsaved. */
export function useUnsavedGuard(dirty: boolean) {
  const confirm = useConfirm();
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    let bypass = false;
    const onClick = async (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (bypass || !link || link.target === "_blank" || link.origin !== location.origin || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (await confirm({ title: "Leave without saving?", body: "What you typed on this page is not saved yet.", confirm: "Leave page" })) {
        bypass = true;
        link.click();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm]);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
