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
  return <main role="status" aria-label={`Loading ${what}`} className="min-h-screen bg-background px-4 py-10"><Skeleton className="mx-auto h-[70vh] max-w-3xl rounded-lg" /></main>;
}

export const PublicMain = ({ children }: { children: ReactNode }) => <main className="min-h-screen bg-background px-4 py-8 md:py-12"><div className="mx-auto max-w-3xl">{children}</div></main>;
