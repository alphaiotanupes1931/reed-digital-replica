# Project implementation rules

- Keep the shared delivery overview in `src/components/DeliveryOverview.tsx` so service and audience pages use consistent, scoped language rather than blanket promises.
- Register audience pages in the existing React Router routes and expose them through the existing navigation so marketing links remain reachable.
- Clearly distinguish concept references from client deliveries while preserving the approved portfolio order; do not infer ownership, performance results, or certifications from external previews.
- Respect reduced-motion preferences in both CSS and custom typing/tilt effects; a global animation setting alone does not stop JavaScript-driven movement.
- Keep client logos in `TrustedBySection` as margin-trimmed asset pointers within uniform contain-fit frames; this balances their visual size without stretching or clipping brand artwork.
- Keep Home Office money, date and month rules in `src/lib/home-office.ts` and let the database trigger set invoice totals and numbers; two copies of the arithmetic drift apart.
- Render Home Office pages inside `HomeOfficeLayout` (sign-in, setup, recovery and passcode screens inside `AuthLayout`) on the site's own `:root` tokens with no forked theme, so they read as the same website; hover and selected rows use `secondary`, because `accent` is solid gold.
- Show the brand through `BrandLockup` everywhere, so the header and Home Office logo cannot drift apart.
- Every tracker entry carries `side` (`personal` or `business`) and `kindOf` derives its type; never total both sides together except for the monthly goal, so home and business money stay separate.
- Section resets go through the `reset_section` database function, which runs as the caller; one transaction under the user's own access rules can't half-delete or reach another account.
- Use local calendar dates (`todayISO`), never `toISOString()`, for a day; UTC shifts evening entries to the next day.
- Keep estimates in their own `estimates` table, never as a kind of invoice, so nothing that lists, totals or charges invoices can pick one up.
- Client emails go through the `send_email` action of `invoice-admin`, which writes the words, link and address from saved rows; browser code only names what to send, so the sender can't be used to mail strangers.
- Pages a client opens (`/i`, `/e`, `/c`) are reached only by a random token through `SECURITY DEFINER` functions; the tables stay closed to signed-out visitors.
- Work out what an invoice, receipt or estimate says once, in `documentParts`; the page, print and PDF only draw it, so the three can't disagree.
- Name every browser tab in `src/lib/page-titles.ts`; only a page whose name depends on its content calls `usePageTitle`, so no route falls back to one shared title.
- Show failures through `friendlyError` (sign-in: `authError`), which hides anything not written as a plain sentence, so raw server text never reaches a page.
- Render the exact `/home-office` route as the public Home Office 101 advertising page outside `HomeOfficeLayout`, with no session check or automatic external redirect; product calls to action go to its own domain.
