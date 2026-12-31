import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AuthNote, useStillPage } from "@/components/home-office/AuthLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

type State = "loading" | "valid" | "done" | "already" | "invalid" | "failed";
const WORDS: Record<Exclude<State, "loading">, [title: string, body: string]> = {
  valid: ["Stop these emails?", "Press the button and we will not email you again."],
  done: ["You're all set", "We won't send these emails to you anymore."],
  already: ["These emails are already stopped", "There is nothing else to do."],
  invalid: ["This link isn't working", "It may be cut short or too old. Open the newest email and press its link again."],
  failed: ["This didn't open", "Check your internet, then try again."],
};

/** Opened from an email any business may have sent, so it names no company. */
const Unsubscribe = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useStillPage();

  useEffect(() => {
    if (!token) return setState("invalid");
    setState("loading");
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/handle-email-unsubscribe?token=${encodeURIComponent(token)}`, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string },
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      setState(data?.reason === "already_unsubscribed" ? "already" : res.ok && data?.valid ? "valid" : res.status >= 500 ? "failed" : "invalid");
    }).catch(() => setState("failed"));
  }, [token, attempt]);

  const stop = async () => {
    setBusy(true);
    setError("");
    const { data, error } = await supabase.functions.invoke("handle-email-unsubscribe", { body: { token } });
    setBusy(false);
    if (error) return setError("That didn't go through. Please try again in a moment.");
    setState(data?.reason === "already_unsubscribed" ? "already" : "done");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
      <div className="w-full max-w-md">
        {state === "loading" ? <div role="status" aria-label="Checking your link" className="grid justify-items-center gap-5"><Skeleton className="h-9 w-64" /><Skeleton className="h-5 w-80 max-w-full" /><Skeleton className="h-14 w-full rounded-full" /></div> : (
          <>
            <h1 className="text-balance text-3xl font-medium tracking-tight">{WORDS[state][0]}</h1>
            <p className="mt-3 text-lg text-foreground/70">{WORDS[state][1]}</p>
            {state === "valid" && <div className="mt-8 grid gap-4"><AuthNote>{error}</AuthNote><Button variant="ink" className="h-14 w-full text-lg" disabled={busy} onClick={stop}>{busy ? "Stopping…" : "Stop these emails"}</Button></div>}
            {state === "failed" && <Button variant="ink" className="mt-8 h-14 w-full text-lg" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
          </>
        )}
      </div>
    </main>
  );
};

export default Unsubscribe;
