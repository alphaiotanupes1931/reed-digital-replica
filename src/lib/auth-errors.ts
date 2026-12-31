import { friendlyError } from "@/lib/home-office";

export const PASSWORD_RULES = [
  { test: (p: string) => p.length >= 8, label: "8 letters or more" },
  { test: (p: string) => /[A-Z]/.test(p), label: "1 capital letter" },
  { test: (p: string) => /[0-9]/.test(p), label: "1 number" },
  { test: (p: string) => /[^A-Za-z0-9]/.test(p), label: "1 symbol, like ! or ?" },
];
export const isStrong = (p: string) => PASSWORD_RULES.every((r) => r.test(p));

/** Says what went wrong with signing in, and what to do about it. */
export function authError(e: unknown): string {
  const { message = "", code = "" } = (e ?? {}) as { message?: string; code?: string };
  const is = (codes: string, words: RegExp) => codes.split(" ").includes(code) || words.test(message);
  if (is("invalid_credentials", /invalid login credentials/i)) return "That email or password isn't right. Check both and try again, or press “I forgot my password”.";
  if (is("email_not_confirmed", /email not confirmed/i)) return "Open the email we sent you and press the link in it. Then sign in here.";
  if (is("user_already_exists email_exists", /already (been )?registered/i)) return "You already have an account with this email. Sign in instead.";
  if (is("over_email_send_rate_limit over_request_rate_limit", /rate limit|for security purposes|too many/i)) return "That was tried too many times. Wait a few minutes, then try again.";
  if (is("same_password", /different from the old password/i)) return "That is your old password. Please pick a new one.";
  if (is("weak_password", /weak|pwned|easy to guess|password should/i)) return "That password is too easy to guess. Please pick a different one.";
  if (is("email_address_invalid validation_failed", /invalid.*email|validate email/i)) return "That email address doesn't look right. Please check it.";
  if (is("signup_disabled", /signups? not allowed/i)) return "New accounts are closed right now. Please contact us for help.";
  if (/account not found|recovery not set up/i.test(message)) return "We couldn't find questions for that email. Check the spelling, or press “Email me a link instead”.";
  if (/verification failed|missing fields/i.test(message)) return "Those answers don't match what we have. Please check them and try again.";
  return friendlyError(e);
}
