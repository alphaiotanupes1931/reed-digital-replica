import { ReactNode } from "react";
import { ErrorState } from "@/components/home-office/ui";
import { Skeleton } from "@/components/ui/skeleton";

/** What a private link shows while it loads, when it fails, and when it no longer works. */
export function PublicState({ missing, error, retry, what }: { missing: boolean; error?: unknown; retry: () => void; what: string }) {
  if (missing) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <h1 className="text-2xl font-semibold">This {what} isn't available</h1>
        <p className="mt-2 max-w-sm text-lg text-foreground/70">The link may be cut short, or it may have been turned off. Ask the person who sent it for a new link.</p>
      </main>
    );
  }
  if (error) return <main className="min-h-screen bg-background pt-24"><ErrorState error={error} retry={retry} /></main>;
  return <main role="status" aria-label={`Loading ${what}`} className="min-h-screen bg-background px-4 py-8 md:py-12"><div className="mx-auto max-w-3xl"><Skeleton className="mb-6 h-12 w-44" /><Skeleton className="mb-6 h-56 rounded-lg" /><Skeleton className="h-[60vh] rounded-lg" /></div></main>;
}

/** Whose page this is: the sender's own logo, or their name when there is none. */
export const PublicBrand = ({ business }: { business: { name: string; logo_url?: string | null } }) => (
  <div className="mb-6 flex min-h-12 items-center">{business.logo_url ? <img src={business.logo_url} alt={business.name} className="max-h-16 max-w-52 object-contain" /> : <p className="break-words font-display text-2xl font-medium tracking-tight">{business.name}</p>}</div>
);

export const PublicMain = ({ children }: { children: ReactNode }) => <main className="min-h-screen bg-background px-4 py-8 md:py-12"><div className="mx-auto max-w-3xl">{children}</div></main>;
