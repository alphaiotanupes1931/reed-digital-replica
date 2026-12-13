# Project implementation rules

- Keep the shared delivery overview in `src/components/DeliveryOverview.tsx` so service and audience pages use consistent, scoped language rather than blanket promises.
- Register audience pages in the existing React Router routes and expose them through the existing navigation so marketing links remain reachable.
- Clearly distinguish concept references from client deliveries while preserving the approved portfolio order; do not infer ownership, performance results, or certifications from external previews.
- Respect reduced-motion preferences in both CSS and custom typing/tilt effects; a global animation setting alone does not stop JavaScript-driven movement.
- Use the shared RDG brand asset pointer for RDG logo placements, including printable documents; keep the separate Home Office mark independent.
- Keep owner-supplied review text and the Google listing link in `src/lib/clientReviews.ts` so homepage and testimonial excerpts stay consistent; do not infer project associations or aggregate ratings.

- Scope contractor-style typography, colors, and presentation to `.marketing-site` so Home Office and internal tools keep their independent theme.
