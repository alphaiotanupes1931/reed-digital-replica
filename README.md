# Reed Digital Group

The Reed Digital Group website and Home Office, the signed-in workspace for running the business.

## What's inside

- **Public site**: services, work, pricing and contact pages.
- **Home Office** (`/home-office`): dashboard, planner, notes, invoices, client portal, bill tracker, taxes, accounting and settings.
- **Client pages**: invoice portal, plus a private link for each shared invoice (`/i/:token`).

## Development

```sh
bun install
bun run dev      # local server
bun run test     # money, date and autosave rules
bun run lint
bun run build
```

Built with React, TypeScript, Vite and Tailwind CSS.

## Data

Every Home Office record belongs to the signed-in user, and database access rules enforce that. Schema changes live in `drizzle/migrations`, earlier ones in `supabase/migrations`, and server functions in `supabase/functions`.
