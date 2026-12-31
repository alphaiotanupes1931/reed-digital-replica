# Project implementation rules

- Keep the shared delivery overview in `src/components/DeliveryOverview.tsx` so service and audience pages use consistent, scoped language rather than blanket promises.
- Register audience pages in the existing React Router routes and expose them through the existing navigation so marketing links remain reachable.
- Clearly distinguish concept references from client deliveries while preserving the approved portfolio order; do not infer ownership, performance results, or certifications from external previews.
- Respect reduced-motion preferences in both CSS and custom typing/tilt effects; a global animation setting alone does not stop JavaScript-driven movement.
- Keep client logos in `TrustedBySection` as margin-trimmed asset pointers within uniform contain-fit frames; this balances their visual size without stretching or clipping brand artwork.
- Keep Home Office money, date and month rules in `src/lib/home-office.ts` and let the database trigger set invoice totals and numbers; two copies of the arithmetic drift apart.
- Render Home Office pages inside `HomeOfficeLayout` (sign-in, setup, recovery and passcode screens inside `AuthLayout`) on the site's own `:root` tokens with no forked theme, so they read as the same website; hover and selected rows use `secondary`, because `accent` is solid gold.
- Show the brand through `BrandLockup` everywhere, so the header and Home Office logo cannot drift apart.
- Use local calendar dates (`todayISO`), never `toISOString()`, for a day; UTC shifts evening entries to the next day.
