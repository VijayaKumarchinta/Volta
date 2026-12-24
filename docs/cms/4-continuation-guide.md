# Volta CMS: continuation guide (hand-off to another coding agent)

Written 2026-12-11 on branch `feat/cms`. Read this whole file first; the paste-ready prompt for the agent is at the
very end (§12). Companion docs, all in `docs/cms/`: `frontend-review.md` (what the storefront is and what is wrong
with it), `2-backend-plan.md` (the original architecture/plan), `3-build-prompt.md` (the original build brief).
Where this guide disagrees with `2-backend-plan.md`, **this guide wins** (see §4 for the deliberate changes).

## 1. The goal in one paragraph

Volta sells 18K gold-plated jewellery and pure-silver god idols in India. The storefront is a React SPA whose content is
hardcoded in source files. We are adding a backend + admin panel so the owner can manage products, collections, media,
reviews, redirects, site settings, and **edit the layout and copy of the homepage and any other page** (add / remove /
reorder / hide blocks, create new pages, draft → preview → publish → roll back) without a developer. Hosting: GCP Cloud
Run (one service) + Postgres on Neon + a Cloud Storage bucket for images. The admin must look like the storefront.
The owner wants a **clean, organised, easy-to-read codebase**. Deploying and credentials are NOT part of this hand-off
(see §11): Claude will do the deploy later once the owner supplies credentials.

## 2. Current state (verified)

Branch `feat/cms`, forked from `main` (`fd0bb31`). Everything below is committed on this branch.

**Done and verified**
- Monorepo: npm workspaces `apps/*`, `packages/*`. Storefront moved (git mv) to `apps/storefront` unchanged.
- `packages/shared` (`@volta/shared`): Zod schemas for 16 block types, globals (header, announcement, trust, footer),
  site settings, and all entity inputs (product, category, collection, review, page, redirect, user, filters, queries).
  Includes `field-spec.ts` (declarative admin-form descriptions) and `blockRegistry` + `validateBlocks`. **Typechecks.**
- `apps/api`: Drizzle schema (`src/db/schema/*`) + generated migration `drizzle/0000_*.sql`; config; db client;
  migrate script; error handler; session auth + CSRF + owner guard; audit helper; storage drivers (local disk, GCS);
  scrypt password hashing; preview-token signing; modules **auth**, **users**, **media** (upload → sharp → WebP variants
  → storage; list; alt edit; delete-if-unused). **Typechecks.**
- Smoke test passed: dev DB starts, migration applies, server boots, `/healthz` OK, unauthenticated admin calls → 401,
  bad login → 401 `invalid_credentials`.

**Not done (everything else)**: catalogue/collections/filters/reviews/pages/globals/settings/redirects/subscribers/audit
API routes, public API, seed script, the whole admin app, storefront switched to the API, tests, SEO/meta injection,
Dockerfile/CI/deploy runbook, README, decisions log, owner walkthrough.

**Nothing in the API has automated tests yet.** Do not trust untested code; write tests as you go (§9).

## 3. Run it

```bash
npm install                      # npm 12 prints an "install-scripts" warning; it is harmless here
npm run dev:db -w @volta/api     # terminal 1: local Postgres (PGlite, no Docker) on :54329, data in apps/api/.data
cp apps/api/.env.example apps/api/.env   # already present locally, git-ignored
npm run db:migrate               # applies drizzle/ migrations
npm run dev:api                  # terminal 2: API on :8080
npm run dev -w @volta/storefront # storefront (Vite)
```
Root `npm run dev` starts the local database, API, admin, and storefront together.
`npm run typecheck` / `npm test` / `npm run build` run per workspace.

**Environment gotchas (learned the hard way)**
- **Docker is not usable on this machine** (permission denied on the socket). Do not plan on Docker for local dev/tests.
  PGlite (`@electric-sql/pglite@0.3.2` + `pglite-socket@0.0.6`, versions pinned) is the local Postgres.
- PGlite serves **one connection at a time**: `.env` sets `DB_POOL_MAX=1`. Never run queries concurrently in tests
  through a bigger pool (`Promise.all` on the pool is fine at max 1, it just serialises). Do not use Postgres extensions
  (pgcrypto etc.); `gen_random_uuid()` is built in.
- Production uses Neon via plain `pg` with TLS. Use the **pooled** (`-pooler`) connection string for the app,
  the direct one for migrations if pooled misbehaves.
- Node here is v26; `tsx -e` one-liners with top-level await fail (cjs eval): put code in a file.
- When killing dev servers use `fuser -k 8080/tcp 54329/tcp`, not `pkill -f` with a pattern that matches your own shell.

## 4. Architecture and the deliberate deviations from `2-backend-plan.md`

One Cloud Run service (`apps/api`, Fastify 5 + TypeScript + Drizzle + pg + Zod) that serves:
`/api/public/*` (cached, published-only), `/api/admin/*` (session + CSRF), `/media/*` (local dev only),
`/admin/*` (built admin SPA), and `/` (built storefront SPA with server-side meta-tag injection). One domain, one container.

Deviations (record each in `docs/cms/decisions.md` with one line of why):
1. **Single service serves the static apps** (not GCS+CDN). Simpler deploy; CDN can be added later.
2. **Media upload goes through the API** (multipart, 15 MB cap) instead of browser→GCS signed URLs, because the server
   must create the resized WebP variants anyway. Already implemented in `modules/media`.
3. **scrypt (Node built-in) instead of argon2id**: no native module to compile in the container.
4. **No `menus` table.** Header links live in the `header` global; footer links in the `footer` global. Fewer concepts.
5. **`globals` table also stores `settings`** (site settings). Header/footer/announcement/trust have draft + publish;
   `settings` takes effect immediately.
6. **Pages**: working copy in `pages.draft_blocks`; **publish** snapshots into immutable `page_versions` and sets
   `pages.published_version_id`; **restore** copies a snapshot back into `draft_blocks` (does not auto-publish).
   Draft saves validate only the block envelope (id/type/visible/props-is-object); **publish validates every block's
   props strictly** with `validateBlocks` and returns all issues. Drafts may be incomplete (empty image slots).
7. **Product filter attributes are a JSONB column** (`products.attributes`: `{ material: [...], colour: [...], style: [...] }`)
   governed by the `filter_definitions` table, not a join table. "Collection" is a real table (not an attribute).
8. **Prices are integer paise in the DB**; admin forms and the public API use **rupees**. Helpers: `toPaise`/`toRupees`.
9. Admin list endpoints use `limit/offset` (+`total`), not cursors. Fine at this scale.
10. Smart collections: rule = categories + attributes + badge + price range, evaluated by the same query builder as the
    public product list.

Cross-cutting rules: one error shape `{ error: { code, message, fields? } }` (already in `plugins/errors.ts`);
Zod parses every body/query/param; every admin write calls `audit()`; slugs are the public identifiers;
public endpoints return **published/active data only**; images are referenced as `{ mediaId, alt }` and the API
swaps them for `ResolvedImage { src, srcSet, width, height, alt }` using `resolveImageRefs` (already written).

## 5. Repo map (what exists, what to add)

```
apps/api/src
  config.ts  app.ts  server.ts  routes.ts  types.d.ts          # done
  db/client.ts  db/migrate.ts  db/schema/*.ts                  # done (schema); add db/seed/ (TODO)
  lib/{http,password,tokens,storage,audit}.ts                  # done
  plugins/{errors,auth}.ts                                     # done
  modules/{auth,users,media}/                                  # done
  modules/{categories,products,collections,filters,reviews,pages,globals,settings,
           redirects,subscribers,audit,dashboard,public,site}/ # TODO — each: routes.ts, service.ts (+ schema.ts if needed)
apps/api/scripts/dev-db.ts   apps/api/drizzle/   apps/api/tests/ (empty)
packages/shared/src          # done; extend only when a field is genuinely missing
apps/admin                   # TODO (React + Vite + TS)
apps/storefront              # existing JS app; TODO: switch to API, delete dead code (§7)
infra/                       # TODO Dockerfile, cloudbuild.yaml, deploy.md
docs/cms/                    # add decisions.md, owner-walkthrough.md; root README.md
```
Module convention: `routes.ts` is thin (parse → call service → audit → reply); logic lives in `service.ts`
(plain functions taking `db: Executor`); no module imports another module's routes; shared helpers in `lib/`.
Register new routes in `src/routes.ts` (admin ones inside the `secured` scope).

## 6. Backend work remaining (spec)

### 6.1 Admin endpoints (all under `/api/admin`, behind `requireAuth`; 201 on create, 204 on delete)
- **categories**: CRUD (`categoryInput`). Deleting a category with products → 409.
- **products**: list (search `q`, `category`, `status`, `limit/offset`), get (with variants, media, collectionIds),
  create/update (`productInput`; replace variants/media/collection links in one transaction; keep variant ids stable when
  `id` is given), delete (or archive), bulk status change `POST /products/bulk {ids, status}`, CSV export, CSV import
  (dry-run + commit). Slug uniqueness → 409 via `rethrowUnique`. Rating is **not stored**: derive from approved reviews.
- **collections**: CRUD (`collectionInput`); manual membership ordered via `collection_products.sort_order`; smart rule stored.
- **filters** (`filter_definitions`): CRUD by `key`.
- **reviews**: list (status filter), create, update, delete, approve/reject. Only `approved` reviews are ever public.
- **pages**: list; create (`pageInput`; slug unique; reserved: `home` must have template `home`, `collections` template `collection`);
  get (meta + `draftBlocks` + `hasUnpublishedChanges` = draft ≠ published snapshot + version list);
  update meta; `PUT /pages/:id/draft {blocks}` (envelope validation only); `POST /pages/:id/publish {note?}`
  (strict `validateBlocks` → 422 with `issues[]` listing `blockId/path/message`; else insert version `number = max+1`,
  set `published_version_id`); `POST /pages/:id/unpublish`; `POST /pages/:id/restore/:number`; `DELETE` (not `home`/`collections`);
  `POST /pages/:id/preview` (body: blocks → returns **resolved** blocks for the admin iframe, tolerant: a block whose props
  fail validation is returned with `error` instead of throwing); `GET /pages/:id/preview-link` (signed token, 1 h,
  `signPreviewToken`) so the draft can be opened at `<site>/<slug>?preview=<token>`.
- **globals**: `GET /globals` (all keys with published + draft + `hasDraft`), `PUT /globals/:key/draft`, `POST /globals/:key/publish`,
  `DELETE /globals/:key/draft` (discard). Validate with `globalSchemas[key]`. **settings**: `GET/PUT /settings` (`siteSettings`).
- **redirects**: CRUD (`redirectInput`; prevent loops / self-redirect).
- **subscribers**: list, CSV export, delete. **audit**: list newest-first with filters. **dashboard**: counts of drafts,
  products without photos, low stock (`stock_qty` ≤ 3 when tracked), pending reviews, unpublished page changes, recent audit.
- Writes must go in a transaction when they touch several tables.

### 6.2 Public endpoints (`/api/public`, no auth, `Cache-Control: public, max-age=60, stale-while-revalidate=300` + ETag)
Output shapes are the contract with the storefront; keep them stable.
- `GET /site` → `{ settings: <public subset: brand, contact, commerce.mode + enquiryMessage, delivery eta, seo>, header, announcement, trust, footer, categories: [{slug,name,href,image}] (active, ordered), redirects: [{from,to,status}] }` — one bootstrap call. Globals come from `published`.
- `GET /pages/:slug` → `{ page: {slug,title,template,seo:{title,description,image}}, blocks: [{id,type,props,data?}] }`
  from the **published version**; invisible blocks dropped; `props` has images resolved; `data` holds server-resolved
  references: `product_carousel`→`data.products: ProductSummary[]`; `idols_feature`→`data.featured`, `data.items` (name, price, href from the live product);
  `collection_showcase`→`data.collections[i].products` (with studio + on-model image, `category` slug) and tab labels from category names;
  `reviews`→`data.reviews`. 404 if unpublished. With `?preview=<token>` return the **draft** instead (verify token matches the page id).
- `GET /products?category=&collection=&q=&limit=&offset=` → `{ items: ProductSummary[], total }` active only.
  `GET /products/:slug` → `ProductDetail`. `GET /products/:slug/related` → `{ lookWith: ProductSummary[], youMayLike: ProductSummary[] }`
  (replicate the logic in `Product.jsx` lines ~160-175: other categories first, then same category).
- `GET /collections`, `GET /collections/:slug` (`{collection:{title,description,hero,seo}, ...}`), `GET /categories`,
  `GET /filters` → `{ groups: [{key,title,options[]}] }` (definitions, plus implicit "Jewellery" = categories and "Collection" = filterable collections).
- `GET /search?q=` (same as products with `q`), `GET /reviews?product=`, `POST /subscribe` (`subscribeInput`, idempotent, rate-limited 5/min),
  `POST /pincode-check` (`pincodeInput` → `{ serviceable, etaMinDays, etaMaxDays, estimatedDate }` per `settings.delivery`; mode `all` accepts any valid pincode; skip Sundays in the date maths like the old fake did).
- `GET /sitemap.xml`, `GET /robots.txt` (root paths, not under `/api`).

`ProductSummary` = `{ id, slug, name, href: '/product/<slug>', category: {slug,name}, price, compareAt|null, priceFrom: boolean, badge|null, rating: {avg,count}|null, image: ResolvedImage|null, images: ResolvedImage[], onModelImage: ResolvedImage|null, attributes, inStock }`
(`price` = lowest variant price in rupees; `compareAt` only if the cheapest variant has one).
`ProductDetail` = summary + `description, material, purity, variants:[{id,label,sku,price,compareAt,weightG,heightIn,inStock}], optionGroups (from category), careText, certificateText, seo`.
Avoid N+1 queries: load variants/media/ratings for a page of products with `inArray` batches.

### 6.3 Seed (`src/db/seed/`, run with `npm run db:seed`, idempotent)
Reads the **existing storefront data from git history of this branch** (`apps/storefront/src/products.js`, `data/home/*`,
`data/collections.js`, `constants/routes.js`, `public/photos/CREDITS.md`) and local images, and builds a complete working site.
Move `apps/storefront/public/photos/**` to `apps/api/seed-assets/photos/**` (`git mv`) and import each used file through
the **same `uploadImage` pipeline** (so variants exist). Required behaviour:
- Owner user from env `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` (dev defaults allowed only when `NODE_ENV=development`;
  refuse to seed an admin in production without them). Print what was created.
- Categories: rings, necklaces, bracelets, silver-god-idols (active); **earrings = draft** (no products yet, hidden from nav).
  Per-category `optionGroups` from `Product.jsx` (`SIZES`, `FINISHES`) and `careText`/`certificateText` from its accordion
  copy with tokens `{purity} {weight} {height} {name}` (idols vs jewellery wording differs).
- Products: the **19 real catalogue items** from `products.js` (12 jewellery, 7 idols). Idols get 3 variants (2", 4", 6": price, weight, height, compare-at **null**) with the **4" variant first**. Use the **catalogue** idol prices, not the conflicting homepage prices.
  **Do not seed the 7 fake "extra pieces" or the `women-NN` / `placeholder-NN` items.** Do not invent MRP: `compareAt = null`
  (the old ×1.4 "discount" was fake). Do not seed ratings or the sample testimonials. Attributes: material from the product,
  colour/style only where they are true (idols: Silver/Temple; do not copy the index-based fabrication). Photos from the local
  `product-0N-*.jpg` / `idols/arch-*` sets instead of the Unsplash hotlinks, alt = product name.
- Collections: `best-sellers`, `new-arrivals`, `signature` (manual, using the old `bestSellers`/curated lists), `sacred-idols`
  (smart: category `silver-god-idols`). Mark `best-sellers`, `new-arrivals` filterable.
- Filter definitions: material, colour, style (options from `data/collections.js` `SIDEBAR_GROUPS`).
- Pages: `home` (template home) rebuilt from blocks equivalent to today's `Home.jsx` — hero_panels (**Rings + Necklaces only**; there is no earrings product),
  category_grid (rings, necklaces, bracelets, silver idols), product_carousel (best-sellers), trust_bar, idols_feature,
  collection_showcase (signature), newsletter; `collections` (template collection): listing_hero, product_listing (the 3 editorial tiles), collection_story (the SEO copy from `Collections.jsx`);
  `about` and `contact` as **unpublished** content pages with a clearly-marked placeholder rich_text. Publish home + collections.
- Globals: header (links Home/Shop/Silver Idols/Contact → `/`, `/collections`, `/collections/silver-god-idols`, `/contact`), announcement
  (the 3 existing messages, flagged "confirm" in the admin hint), trust (the 4 existing), footer (existing columns **with real
  hrefs**: Shop → category pages; Help → `/contact`; omit pages that do not exist; social empty), settings (`commerce.mode = 'enquiry'`,
  delivery 3–5 days / mode `all`, copy "Free shipping across India", "30-day returns" kept but listed in `decisions.md` as claims the owner must confirm).
- Redirects: none. Reviews: none (hide ratings until real reviews exist).

### 6.4 Site module (SEO + static serving) — `modules/site/`
Only active when `STOREFRONT_DIR` / `ADMIN_DIR` are set. Serve `ADMIN_DIR` at `/admin` (SPA fallback to its index.html) and
`STOREFRONT_DIR` at `/` (hashed assets: `Cache-Control: public, max-age=31536000, immutable`; HTML: `no-cache`).
For storefront HTML routes (`/`, `/collections/:slug`, `/product/:slug`, `/:pageSlug`) read the built `index.html` once, and per request replace
the `<title>`, description, canonical, `og:*` tags and inject `<script type="application/ld+json">` (Product / Organization / BreadcrumbList)
using the DB. Unknown paths: apply `redirects`, else serve the SPA with HTTP 404 only for clearly invalid product/collection slugs.
Never let static serving swallow `/api/*` 404s.

## 7. Storefront work remaining (apps/storefront, plain JS + React; keep Tailwind/CSS as is)

**Delete dead code first** (verified unreachable from `main.jsx`; `git rm`): `components/{BestSellers,Categories,Craftsmanship,Cursor,GiftNewsletter,Hero,Marquee,NavbarLegacy,Odometer,OurWorks,Reveal,Ring3D,SacredIdols,Testimonials,TiltCard,Trending}.jsx`,
`pages/HomeLegacy.jsx`, `components/home/featured-products/*`, `data/home/featured-products.js`, `testimonials.js`.
After the API switch also delete `products.js`, `images.js`, `data/collections.js`, `data/home/*.js`, `constants/routes.js` content that is data
(keep a tiny `routes.js` if useful), `public/placeholders/` (unreferenced SVGs; grep first), and the moved `public/photos`.
Rename `package.json` leftovers; drop unused deps afterwards.

**Data layer**: `src/api/client.js` (fetch wrapper, base `/api/public`, in dev Vite proxies `/api` and `/media` to `:8080`),
small in-memory cache + `useApi(key, fetcher)` hook (loading/error/data), `SiteProvider` loading `/site` once (header, footer, announcement, trust,
settings, categories, redirects). Provide `usePage(slug)`, `useProducts(params)`, `useProduct(slug)`.

**Router** (`App.jsx`): `/`→page `home`; `/collections`, `/collections/:slug`→page `collections`; `/product/:slug`; `/search`; `/:pageSlug`→content page;
real **404 page** instead of `*`→Home; apply `site.redirects` before 404. Delete routes/links to bag, wishlist, account, blogs
(in `commerce.mode === 'enquiry'` hide heart + bag icons in `SiteHeader` and `MobileDock`, and turn "Add to Bag"/"Buy Now" into an
**Enquire on WhatsApp** link built from `settings.contact.whatsapp` + `commerce.enquiryMessage` (`{product}`, `{price}` tokens); product cards show no add-to-bag).

**Block renderer** `src/blocks/BlockRenderer.jsx`: `type → component` map; each block gets `props` and `data` from the API. Reuse existing components
through tiny adapters, shape reference (what the components expect today):
- Hero: `panels=[{id,index:'01',title,href,media:{type:'images',intervalMs,images:[{src,srcSet,alt}]},objectPosition}]`. **Change `Hero.css` line 2** from `repeat(3,1fr)` to `repeat(var(--hero-panels,3),1fr)` and set `--hero-panels` from the panel count.
- ShopByCategory: `categories=[{slug,label,href,image:{src,alt}}]`, props `eyebrow`, `heading`.
- BestSellers/ProductCard (`components/ui`): product `{id,name,href,image,images,price,compareAtPrice,badge}`; props `title, linkLabel, linkHref`.
- TrustBar: `items=[{id,icon,title,text}]` from the `trust` global. IdolsSection: `featured {id,kicker,name,href,price,specLine,image,studioImage}`,
  `idols [{id,name,href,price,spec,studioImage,closeUpImage}]`, `allHref, contactShadow, imageFit, title, moreLabel`.
- CollectionShowcase: `collections=[{id,label,heading,exploreLabel,exploreHref,switcherImage,filters:[{id,label}],products:[{id,name,href,category,price,studioImage,onModelImage}]}]` (filters include an "ALL" tab first).
- JewelleryBox: `eyebrow,title,text` + **`onSubscribe` must POST `/subscribe`**; show the success message only on success and an error on failure (today it silently discards emails).
- New small blocks to build in the same visual language using `tokens.css`: `rich_text` (render Markdown subset safely: paragraphs, bold, italic, links, lists; escape HTML; no `dangerouslySetInnerHTML` of raw input), `image_banner`, `image_text_split`, `faq` (accessible disclosure), `reviews` (renders nothing if empty), `spacer`.
- Collections page blocks: `listing_hero` (quick links select a category), `product_listing` (move the logic of `pages/Collections.jsx` here: fetch all active products + `/filters`, **filter/sort client-side**, editorial tiles from props, route slug → initial category/collection), `collection_story` (heading = collection title + suffix; body = collection description or fallback).
**Layout-shift rule (highest technical risk):** `App.jsx` runs Lenis + GSAP ScrollTrigger and pinned sections measure page height. Render a fixed-height skeleton until `usePage` resolves, then after blocks mount call `ScrollTrigger.refresh()` and `lenis.resize()` (see `ScrollManager` and the debounced `later()` in `App.jsx`). Test by loading `/` on a throttled network and scrolling.

**Product page** (`pages/Product.jsx`, keep Tailwind visuals): replace `products.js` lookups with `useProduct(slug)` + `/related`. Map: idol size selector ← `variants` (label/height/weight/price/compareAt); jewellery selectors ← `optionGroups`; accordions: description, "Material & Care" ← `careText` with tokens, "Certificate" ← `certificateText`, "Shipping" ← `settings.delivery.shippingText`; the four USP badges ← `trust` global; pincode checker ← `POST /pincode-check`; show strike-through price only when `compareAt` exists; show rating only when `rating` is non-null; set `document.title`/meta; breadcrumb links must point to real pages (`/collections/<category-slug>`). `ProductModel` (three.js) stays as is — **check it for external fetches** (drei `Environment` presets load HDRs from a CDN, which the API's CSP `connectSrc: 'self'` would block; either bundle the asset or extend the CSP deliberately).
Replace `components/Footer.jsx` data with the `footer` + `trust` globals (keep markup/classes). Header links, announcement bar and mobile-dock categories come from `/site`. Add a **`/search`** page (grid of `ProductCard` from `GET /search?q=`).
Do **not** restyle; storefront visuals/animations must not regress. Unifying Tailwind (Product/Footer) with `tokens.css` is out of scope (note it in `decisions.md`).
Preview mode: when `?preview=<token>` is present fetch the draft with that token; when the page is inside an iframe and the URL has `?cms-preview=1`, listen for `window.addEventListener('message')` events `{type:'volta-preview', blocks}` from the admin origin and render those resolved blocks live.

## 8. Admin app (`apps/admin`, React 18 + Vite + TypeScript)

Stack: react-router, TanStack Query, `@dnd-kit/core` + `@dnd-kit/sortable`, plain CSS using the storefront's design tokens (copy the **variables** from
`apps/storefront/src/styles/tokens.css` into `apps/admin/src/styles/tokens.css`; same fonts: Cormorant Garamond headings, Inter UI).
Look and feel (from `frontend-review.md` §6): page `#f8f6f2`, surfaces `#ffffff`/`#efece6`, ink `#0d1117`, muted `#8a8f98`, accent gold `#a98a2f`,
hairlines `rgba(13,17,23,.16)`, radii 6/10/16 px, easing `cubic-bezier(0.22,1,0.36,1)`, 200 ms UI transitions, single-colour 1.5 px-stroke icons,
focus ring `2px solid #B8925A`. Calm, spacious, editorial: **not** a generic dashboard template. Built at base `/admin/`; dev proxy `/api` → `:8080`.
Auth: cookie session; keep `csrfToken` from `/auth/me` or login in memory and send `X-CSRF-Token` on every mutating request; on 401 go to login.

Screens (each with loading, empty, error states; keyboard accessible; usable at 390 px):
1. Login. 2. Dashboard (cards from `/dashboard`). 3. **Products** (table: search, category/status filters, bulk status, CSV import/export; editor: details, variants table with rupee inputs and "stock tracked?", drag-ordered gallery with role studio/on-model/detail and alt text, attribute multi-selects from filter definitions, collections, SEO, status; unsaved-changes guard).
4. Categories (incl. option groups, care/certificate text). 5. Collections (manual picker with drag order; smart rule builder; filterable toggle). 6. Filters.
7. **Pages**: list; editor = left block list (drag to reorder, eye toggle, duplicate, delete, "Add block" dialog listing `blockDefinitions` for the page's template) + centre form generated from `FieldSpec` + right **live preview iframe** of the storefront (`?cms-preview=1`, send `postMessage` with resolved blocks from `POST /pages/:id/preview`, debounced 400 ms); autosave draft (debounce 1.5 s) with "Saved ✓/Saving…" state; Publish (shows server `issues[]` mapped to blocks/fields), Version history (restore), Unpublish, "Open preview in new tab".
8. **Site** (globals): header & nav, announcement, trust items, footer — generated from `globalDefinitions` fields, each with draft/publish/discard; Settings form (contact, commerce mode, delivery incl. pincode list paste box, SEO defaults).
9. Media library (grid, upload with drag-drop + progress, search, alt text edit, delete with usage error shown, **picker modal reused by every image field**).
10. Reviews moderation. 11. Redirects. 12. Audience (subscribers). 13. Users (owner only). 14. Audit log. 15. Account (change password).
Generic `FieldRenderer` must support every `FieldSpec` type in `packages/shared/src/field-spec.ts` (`text textarea rich number bool link image imageList productRef productList collectionRef categoryRef categoryList select list group`, with `showIf`). The `link` field offers a picker (pages, collections, categories, products) plus free text. `rich` = textarea with a short help line for the Markdown subset and a small toolbar (bold, italic, link, list).
Keep components small; one folder per screen; shared UI in `src/ui/`; API calls typed in `src/api/`.

## 9. Testing and quality bar
- `packages/shared`: Vitest — every block's `defaults` + a valid sample parse; invalid samples fail; `validateBlocks` returns per-block issues.
- `apps/api`: Vitest + the dev PGlite (start `PGLiteSocketServer` in a `globalSetup`, migrate, truncate between tests; pool max 1) via `app.inject()`.
  Cover per route group: 401 without session, 403 without CSRF header, validation error shape, happy path, 409 conflicts; plus: login lockout, page publish → version numbering → restore, public endpoints return only published/active data, media upload+delete-in-use, smart collection query, pincode check, subscribe idempotency.
- `apps/admin`: component tests for `FieldRenderer`; Playwright smoke (optional if time): login → create product → edit homepage block → preview → publish.
- Gate before declaring a phase done: `npm run typecheck`, `npm test`, `npm run build` all green, then **run the app and use it** (browser for UI, curl for API). Commit per phase with a descriptive message.
- Code style: TypeScript strict, no `any` without a comment, no dead code or commented-out code, descriptive names, comments only for the "why", files ≲ 250 lines, no copy-paste duplication (extract helpers).

## 10. Deliverables checklist (definition of done for the agent)
- [ ] 6.1–6.4 backend complete + tests; seed produces a fully working site; `npm run setup` works on a clean clone (≤5 commands in README).
- [ ] Admin app complete (§8), builds to `apps/admin/dist` and works when served by the API at `/admin/`.
- [ ] Storefront reads everything from the API; dead code removed (§7); enquiry mode works; no import of the old data files remains (`grep` proves it).
- [ ] `infra/Dockerfile` (multi-stage: build shared→storefront→admin→api; runtime `node:22-slim`, non-root, runs `node dist/server.js`; env-driven), `infra/cloudbuild.yaml` (install, typecheck, test, build image, run migrations, deploy), `infra/deploy.md` with exact `gcloud` commands (Artifact Registry, Secret Manager, service account with least privilege, bucket + CORS + IAM, Cloud Run flags `--min-instances=1 --concurrency=80 --region=asia-south1`, domain mapping). **Docker cannot be run here**, so also prove the production bundle by `npm run build` then `NODE_ENV=production node apps/api/dist/server.js` with `STOREFRONT_DIR`/`ADMIN_DIR` set; say clearly that the image itself is untested.
- [ ] Root `README.md`, `docs/cms/decisions.md`, `docs/cms/owner-walkthrough.md` (create product → add to collection → add a homepage block → reorder → preview → publish → roll back; plain language, with screenshots optional).
- [ ] Final report: what was verified (with commands), what was not, known issues, and the list in §11.

## 11. What is intentionally left for Claude (the user will come back)
Do **not** attempt these; leave clear TODO notes in `infra/deploy.md`:
1. Real deployment to the owner's GCP project and Neon (needs credentials): creating the Neon project/branches, pooled connection string,
   Secret Manager entries, bucket, service account, Cloud Run deploy, domain + HTTPS, first production seed, post-deploy smoke test.
2. Final polish after real data: fix whatever breaks against Neon/GCS, performance/Lighthouse pass, accessibility pass, security review, backup/restore drill.
3. Owner decisions still open (defaults in force): selling online (cart/orders/Razorpay) is a later phase; confirm shipping/returns/hallmark claims;
   real contact details and legal pages; real product photography (current photos are stock stand-ins per `CREDITS.md`); real reviews.
Credentials the owner will supply: GCP project id + region, Neon connection strings (pooled + direct), domain, bucket name, first owner email.

## 12. Paste-ready prompt for the agent

~~~~text
You are continuing an in-progress build in the git repo at /home/omni/Work/Volta, branch `feat/cms`.
First read, in order: docs/cms/4-continuation-guide.md (the source of truth — read all of it),
docs/cms/frontend-review.md, then skim docs/cms/2-backend-plan.md. Then read the existing code in
packages/shared, apps/api/src and apps/storefront/src so you follow its conventions.

Mission: finish the Volta CMS end to end exactly as specified in the guide: (1) the rest of the API
(admin + public endpoints, seed, SEO/static serving), (2) the admin app that matches the storefront's
look, (3) switch the storefront to the API and delete its dead code, (4) tests, (5) infra files, README,
decisions.md and owner-walkthrough.md. Do NOT deploy and do NOT ask for credentials: deployment is done
later by someone else.

Rules:
- Clean, organised, easy-to-read code is the top priority: small files, flat feature modules
  (routes.ts thin, service.ts logic), descriptive names, no dead/duplicated code, comments only for "why".
- Follow the guide's decisions (§4) and endpoint/output contracts (§6) literally; if you must deviate,
  write one line in docs/cms/decisions.md saying what and why.
- Storefront visuals and animations must not regress. Mind the Lenis/ScrollTrigger layout-shift rule (§7).
- Never invent product data, prices, discounts, reviews or policy claims; follow §6.3 for the seed.
- Work in the phase order: A) backend + seed + tests, B) storefront switch-over, C) admin app, D) SEO/static
  serving + infra + docs. After each phase: run `npm run typecheck`, `npm test`, `npm run build`, then actually
  run the app (curl for API, a browser for UI) and fix what is broken before moving on. Commit per phase with a
  descriptive message. Start the local DB with `npm run dev:db -w @volta/api` (Docker is NOT available; the guide
  explains the PGlite setup and its one-connection limit).
- Be honest in the final report: list what you verified (with the commands), what you could not verify
  (e.g. the Docker image), and any known issues.

Start by writing a short plan of the phases, then begin with phase A. Do not stop to ask questions unless
you are blocked on something only the owner can provide; pick the guide's defaults and note them.
~~~~
