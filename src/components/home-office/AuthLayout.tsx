import { ReactNode } from "react";
import BrandLockup from "@/components/BrandLockup";

/** Shared styling for the screens around the Home Office: sign-in, setup, recovery and the accountant passcode. */
export const authInput =
  "h-11 w-full rounded-md border border-input bg-background px-4 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:border-foreground focus:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm";
export const authLabel = "mb-2 block text-xs uppercase tracking-widest text-muted-foreground";
export const authButton =
  "w-full rounded-full bg-foreground py-3 text-xs uppercase tracking-widest text-background transition-colors hover:bg-foreground/85 disabled:opacity-50";
export const authButtonOutline =
  "w-full rounded-full border border-foreground/30 py-3 text-xs uppercase tracking-widest transition-colors hover:border-foreground disabled:opacity-50";
export const authLink = "text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground";
/** A selectable answer, as a card. */
export const authOption = "rounded-lg border px-4 py-3 text-sm transition-colors";
export const authOptionOn = "border-foreground text-foreground";
export const authOptionOff = "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground";

export const AuthEyebrow = ({ children }: { children: ReactNode }) => (
  <p className="mb-4 text-center text-xs uppercase tracking-[0.3em] text-muted-foreground">{children}</p>
);

export const AuthHeading = ({ title, children }: { title: ReactNode; children?: ReactNode }) => (
  <div className="mb-8 text-center">
    <h1 className="text-3xl font-medium tracking-tight text-balance md:text-4xl">{title}</h1>
    {children && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{children}</p>}
  </div>
);

export const AuthHeader = ({ label = "Home Office" }: { label?: string }) => (
  <header data-auth-header className="border-b border-border bg-background">
    <div className="container mx-auto flex items-center justify-between py-4 md:py-5">
      <BrandLockup />
      <span className="text-xs uppercase tracking-widest text-muted-foreground">{label}</span>
    </div>
  </header>
);

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AuthHeader />
      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
