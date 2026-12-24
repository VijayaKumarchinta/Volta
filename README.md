# Vesenti — storefront, API and admin

Monorepo for the Vesenti store (18K gold-plated jewellery and pure silver god idols).

| Folder | What it is |
| --- | --- |
| `apps/storefront` | The shop visitors see (React + Vite). Every page is built from CMS content. |
| `apps/admin` | The admin panel at `/admin/` (React + Vite + TypeScript): products, pages, media, site settings. |
| `apps/api` | Fastify + Drizzle API. Serves `/api/*`, the media files, and both apps in production. |
| `packages/shared` | Zod schemas shared by all three: the single source of truth for content shapes. |
| `docs/cms` | Design notes, decisions and the owner walkthrough. |
| `infra` | Dockerfile, Cloud Build config and the deployment runbook. |

## Run it locally
```bash
npm install
npm run dev                  # starts the local database, API (:8080), shop (:5173) and admin (:5174/admin/)
npm run db:migrate           # in a second terminal, the first time: create the tables...
npm run db:seed              # ...and add the starter catalogue and pages. Sign in at /admin/ with ID `owner`, password `vesenti-dev-admin`
```
(`npm run setup` does install, migrate and seed in one go once the database is running.)

## Checks
```bash
npm run typecheck && npm test && npm run build
```

Deploying to Google Cloud Run + Neon: [infra/deploy.md](infra/deploy.md). Day-to-day use of the admin: [owner walkthrough](docs/cms/owner-walkthrough.md).

- The storefront has separate cart (`/cart`) and favorites (`/favorites`) pages; the legacy `/basket` route redirects to `/cart`. Checkout is not implemented.