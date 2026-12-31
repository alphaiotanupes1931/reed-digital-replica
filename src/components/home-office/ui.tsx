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
  "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3.5 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus-visible:border-foreground focus-visible:ring-1 focus-visible:ring-ring aria-[invalid=true]:border-destructive disabled:opacity-60 md:text-sm";
export const areaCls = cn(inputCls, "h-auto min-h-24 resize-y py-3 leading-relaxed");

export function PageHeader({ title, description, back, actions }: { title: ReactNode; description?: ReactNode; back?: { to: string; label: string }; actions?: ReactNode }) {
  const { pathname } = useLocation();
  const eyebrow = "mb-4 text-xs uppercase tracking-[0.3em] text-muted-foreground";
  return (
    <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back ? (
          <Link to={back.to} className={cn(eyebrow, "flex w-fit transition-colors hover:text-foreground")}>
            <span aria-hidden className="mr-2">‹</span>{back.label}
          </Link>
        ) : <p className={eyebrow}>{sectionOf(pathname)}</p>}
        <h1 className="break-words text-3xl font-medium leading-tight tracking-tight md:text-4xl">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-base text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, description, action, children, className, flush }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-lg border border-border bg-card", className)}>
      {(title || action) && (
        <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5 md:px-6", flush && "border-b border-border/70 pb-4")}>
          <div className="min-w-0">
            {title && <h2 className="text-lg font-medium tracking-tight">{title}</h2>}
            {description && <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5 md:p-6"}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, detail, tone, to }: { label: string; value: ReactNode; detail?: ReactNode; tone?: "good" | "bad"; to?: string }) {
  const body = (
    <>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className={cn("mt-2 whitespace-nowrap font-display text-[clamp(16px,15.5cqi,28px)] font-medium leading-none tracking-tight tabular-nums", tone === "good" && "text-success", tone === "bad" && "text-destructive")}>{value}</p>
      {detail && <p className="mt-2.5 text-[13px] leading-snug text-muted-foreground">{detail}</p>}
    </>
  );
  const cls = "block min-w-0 rounded-lg border border-border bg-card p-5 [container-type:inline-size]";
  return to ? <Link to={to} className={cn(cls, "transition-colors hover:border-primary")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span aria-hidden className="mb-5 h-px w-10 bg-brand" />
      <p className="font-display text-lg font-medium tracking-tight">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
      <p className="font-display text-lg font-medium tracking-tight">We couldn't load this</p>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{friendlyError(error)}</p>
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

const PILL: Record<InvoiceStatus, [string, string]> = {
  draft: ["Draft", "border-border text-muted-foreground"],
  sent: ["Sent", "border-primary/40 text-brand-ink"],
  overdue: ["Overdue", "border-destructive/40 text-destructive"],
  paid: ["Paid", "border-success/40 text-success"],
  archived: ["Archived", "border-border text-muted-foreground"],
};
export const StatusPill = ({ status }: { status: InvoiceStatus }) => (
  <span className={cn("inline-flex items-center border px-2 py-0.5 font-sans text-[10px] font-medium uppercase leading-4 tracking-widest", PILL[status][1])}>{PILL[status][0]}</span>
);

/** Label, control and inline message. The control receives the id and error wiring. */
export function Field({ label, error, hint, optional, className, children }: {
  label: string; error?: string; hint?: ReactNode; optional?: boolean; className?: string;
  children: (p: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">
        {label}{optional && <span className="font-normal text-muted-foreground"> · optional</span>}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn("mt-1.5 text-[13px] leading-snug", error ? "text-destructive" : "text-muted-foreground")}>{note}</p>}
    </div>
  );
}

export function Choice({ value, onChange, options, placeholder, id, className, ...aria }: {
  value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]; placeholder?: string; id?: string; className?: string; "aria-label"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={id} className={cn(inputCls, "focus:ring-0 focus:ring-offset-0", className)} {...aria}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {options.map((o) => {
          const opt = typeof o === "string" ? { value: o, label: o } : o;
          return <SelectItem key={opt.value} value={opt.value} className="py-2 focus:bg-secondary focus:text-foreground">{opt.label}</SelectItem>;
        })}
      </SelectContent>
    </Select>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: NoInfer<T>) => void; options: { value: NoInfer<T>; label: string }[]; label: string }) {
  return (
    <div className="max-w-full overflow-x-auto scrollbar-hide">
      <div role="group" aria-label={label} className="inline-flex gap-1">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
            className={cn("h-9 whitespace-nowrap rounded-full border px-4 text-sm transition-colors focus-visible:outline-offset-[-2px]", value === o.value ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Stepper({ label, onPrev, onNext, nextDisabled, unit }: { label: ReactNode; onPrev: () => void; onNext: () => void; nextDisabled?: boolean; unit: string }) {
  const cls = "h-9 w-9 p-0 text-lg leading-none";
  return (
    <div className="flex items-center gap-1">
      <Button type="button" variant="quiet" className={cls} aria-label={`Previous ${unit}`} onClick={onPrev}>‹</Button>
      <span className="min-w-[9.5rem] text-center text-sm font-medium tabular-nums">{label}</span>
      <Button type="button" variant="quiet" className={cls} aria-label={`Next ${unit}`} disabled={nextDisabled} onClick={onNext}>›</Button>
    </div>
  );
}

export function FormDialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[92svh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg bg-card p-6 shadow-lg md:p-8", wide ? "max-w-2xl" : "max-w-lg")}>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl font-medium tracking-tight">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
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
            <AlertDialogTitle className="font-medium tracking-tight">{ask?.title}</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">{ask?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full border-foreground/30 hover:border-foreground hover:bg-background hover:text-foreground">Cancel</AlertDialogCancel>
            <AlertDialogAction className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => answer(true)}>{ask?.confirm}</AlertDialogAction>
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
      if (await confirm({ title: "Leave without saving?", body: "Your changes on this page haven't been saved yet.", confirm: "Leave page" })) {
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
