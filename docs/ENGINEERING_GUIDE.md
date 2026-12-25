# Engineering guide

How the Siamsil website and API are put together, and the rules that keep them consistent. Read this one page before website work; it replaces reading the older design documents. The next pieces of work are in [WORK_QUEUE.md](WORK_QUEUE.md).

Language data, translation quality, rights, reviews and releases have their own rules. `CLAUDE.md` lists what to read for those.

## Where things are

| You want to change | Look in |
|---|---|
| Company page (`/`) | `frontend/app/(company)/` with its own `company.module.css` |
| Literature pages | `frontend/app/(public)/<page>/page.tsx`; interactive parts in `frontend/components/` |
| Header, tool rail, phone tabs | `components/PublicHeader.tsx`, `SidebarNav.tsx`, `BottomNav.tsx`; names and order in `lib/literature.ts` |
| Church Hub | `frontend/public/church-manager/`: plain files, no build step, works offline |
| The owner's Studio (private) | `app/(studio)/`, `components/studio/`, `lib/studio/`; read `docs/OWNER_STUDIO_FRONTEND.md` first |
| Calls to the API | `lib/api.ts` only, with types generated from the API |
| Titles, sitemap, addresses, company facts | `lib/site.ts` |
| Redirects, response headers | `next.config.ts`, `lib/security-headers.ts`, `lib/short-addresses.ts` |
| Logos and link pictures | `design/brand/README.md`, `scripts/build-brand.py` |
| API routes | `backend/routers/`; rules in `backend/services/`; settings in `backend/settings.py` |
| Accounts and roles | `backend/identity/` |

## How it fits together

```text
Browser ──► Next.js (frontend/) ──► FastAPI (backend/) ──► language and Bible databases (SQLite, read-only releases)
   └───────────── direct calls ─────────►│
                                         └──► PostgreSQL (accounts, reviews, feedback)
```

- One Next.js app, one FastAPI app, one PostgreSQL database. No new services.
- The language database is a finished release that the API only reads. Website work never changes it.
- Merging to `main` updates the live site.

## Build a page

1. Put it in `app/(public)/<name>/page.tsx` as a server component. Add `"use client"` only to the smallest part that needs it.
2. Export `metadata`: a `title` without "Siamsil" (it is added), a `description` of its own and `alternates.canonical`. Add the page to `PUBLIC_PAGES` in `lib/site.ts` if search engines should list it.
3. Start with `PageBand` (or `InfoPage` for plain reading). They hold the page's one `<h1>`. The site shell already has the one `<main>`, so never add another.
4. Load data through `lib/api.ts`. Turn a failure into a message with `describeApiProblem` and show it with `StatusNotice`. Empty results use `StatusNotice tone="empty"`.
5. When a server-rendered page calls an API route that has a request limit, pass the visitor's address (`lib/client-address.ts`), as `zomitranslate/page.tsx` does.
6. Icons come from `components/Icons.tsx`. No emoji in the interface.
7. Add the page to the lists in `scripts/site-check.mjs` and `scripts/compare-pages.mjs`.

## Styles

- **New styles go in a CSS Module** beside the component (`Name.module.css`). The company page is the model to copy.
- **The shared stylesheets in `app/*.css` may only shrink.** `lib/style-budget.test.ts` fails when they grow. After removing something, lower its limits.
- Use these variables and no others: `--ds-bg`, `--ds-surface`, `--ds-surface-2`, `--ds-ink`, `--ds-ink-2`, `--ds-ink-3`, `--ds-line`, `--ds-link`, `--ds-focus` (they follow Light and Dark), and `--si-brand-navy`, `--si-brand-gold`, `--si-brand-gold-light`, `--si-font-ui`, `--font-playfair`.
- Do not use `--navy`, `--gold`, `--gray`, `--st-*` or `--glass`. They are left over from earlier designs, are defined several times, and "navy" and "gold" are really greys.
- Two breakpoints: phone up to 767px, tablet up to 1023px.
- Never write an unlayered rule for `*`. It overrides Tailwind's spacing classes across the site.
- Text sizes: 12, 14, 16, 18, 22, 28px, and a fluid size for page titles. Corners: 6, 10, 16px, or a full pill.

## Security

- Every public response carries the headers in `lib/security-headers.ts`. The Studio has a stricter set in `proxy.ts`; do not merge the two.
- The policy does not restrict scripts yet. Public pages are built ahead of time, so Next.js's inline scripts cannot carry a one-time code. See task A1.
- Text from people or the API is shown as text, never as HTML. `dangerouslySetInnerHTML` is only for the two fixed start-up scripts and the escaped search-engine data.
- Secrets live in the server's settings, never in the code, in `NEXT_PUBLIC_*` variables, or in a pull request. This repository is public.
- Do not log what people type. The API's access log records the route only.

## Check your work

Run these from `frontend/`. They print one line per check and show details only for a failure.

| Command | What it does | Time |
|---|---|---|
| `npm run check` | Lint, types, unit tests and the production build, side by side | 20 s |
| `npm run check:site` | Every page in a browser: accessibility, sideways scrolling, titles, headings, headers, weight | 1 min |
| `npm run check:site -- /library` | The same for one page (build first) | 5 s |
| `npm run look:save`, `npm run look:compare` | Lists pages whose appearance changed. Use around every style change | 1 min |

For the API, from the repository root: `python -m unittest discover -s backend/tests -p "test_*.py"`. After changing an API route, run `npm run api:generate` in `frontend/`.

`scripts/site-check.known.json` lists problems that already existed. When you fix one, the check asks you to delete its line. Never add a line to make a check pass.

**A change is done when** `npm run check` and `npm run check:site` pass, `look:compare` lists only pages you meant to change, it works at 320px wide and in Dark, and the pull request says what was not tested.

## Working in small steps

- One task, one branch, one small pull request. Name the task in the title.
- Read the files the task names, not the whole folder. Search `app/globals.css` for a class instead of reading it.
- Stop and ask the owner about prices, legal text, names, language decisions, rights, production settings, or anything that deletes data.
- Hand over to a more capable model when a task is marked **Architect**, when two tries have failed, or when a fix needs changes in more than about eight files.

## Decisions already made

| Decision | Why |
|---|---|
| One app for the company page and Literature | One address, one deployment, shared header rules |
| Short addresses such as `laisiangtho.siamsil.org` only redirect | One site for search engines, and people keep their saved items |
| Church Hub stays separate, plain files | Church records stay on the church's own device; it must work offline |
| Literature keeps the books-and-quill logo; the S is the company's | Owner's choice |
| Playfair Display for Literature headings, Inter for the company page | Owner's choice |
| No accounts or payments yet | Not released; pages say so plainly |
| Shared styles are frozen, and pages move to CSS Modules one at a time | Safer than one large rewrite |
