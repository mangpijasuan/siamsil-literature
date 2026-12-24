# Work queue

Small, ready-to-do tasks, in order. Each fits one session and one small pull request. Read [ENGINEERING_GUIDE.md](ENGINEERING_GUIDE.md) first, then only the files a task names.

**To start:** ask for "the next task in docs/WORK_QUEUE.md", or name one ("do W3"). Take the first unticked task that is not marked **Owner** or **Architect**. In the same pull request, tick it and add the PR number.

Unless a task says otherwise, finish with `npm run check` and `npm run check:site`, and delete the fixed lines from `scripts/site-check.known.json`.

## Website: quick repairs

- [ ] **W1. Logo link name.** On almost every page the logo link's visible text and its spoken name disagree (`label-content-name-mismatch`, 28 lines in the known list). In `components/PublicHeader.tsx` and the footer (`components/HomeFooter.tsx`), remove the `aria-label` from the link and let its content give the name, with a visually hidden "home". In `BrandWordmark.tsx`, replace the letter-by-letter "Literature" with one word spaced by CSS. Check with `look:compare` that the logo looks the same. Three pages have a second case: check what is left.
- [ ] **W2. One `<main>` per page.** `/bible/search`, `/learning/citizenship`, `/learning/courses`, `/zomi-language` and `app/(public)/error.tsx` add a second `<main>` inside the shell's. Change theirs to `<div>`, or `<section>` if labelled. Check that no style uses `main` as a selector for them.
- [ ] **W3. Titles, descriptions, addresses.** `/songs` says "Siamsil" twice. `/library`, `/songs`, `/bible/search`, `/learning/courses` and `/learning/citizenship` have no canonical address. `/bible/search` and `/bible` without its versions database use the default description.
- [ ] **W4. Smallest phones and the 404 page.** `/library` and the 404 page scroll sideways at 320px. The 404 page also needs an `<h1>`: let `StatusNotice` take a heading level and use it there.
- [ ] **W5. Company page picture.** The books image on `/` is 547 KB, more than everything else on the page together. Make a WebP at twice its displayed size (aim for under 60 KB) and use it.
- [ ] **W6. Zomi Language page weight.** It downloads an 83 KB code font for one word. Use the normal font there. The page should fall under the 650 KB limit.
- [ ] **W7. Unused pictures.** Delete from `frontend/public/`: `file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`, `literature-books-quill.jpg`, `siamsil-wordmark-navy.png`, `siamsil-wordmark-white.png`, and in `theme/`: `photo-*.webp`, `stat-*.png`, `tile-*.png`, `nav-about.png`, `nav-help.png`, `nav-home.png`, `nav-profile.png`, `nav-resources.png`. Search for each name first. The other `nav-*.png` files are used through a built name in `SidebarNav.tsx`; keep them.
- [ ] **W8. Church Hub repairs.** Fix the heading order on its home screen, let the keyboard reach the scrolling giving table, and make the version in `app.js` match `sw.js`. Raise the version in `index.html`, `sw.js` and `lib/church-hub.test.ts` together, so returning visitors get the change.
- [ ] **W9. Literature footer.** On `/literature` the footer sits inside `<main>`. Move it into the shell for website pages, so About, Help, Pricing, Publisher and Bookstore get the same footer.

## Website: a more polished look

Save pictures with `look:save` first. Keep every word of content.

- [ ] **P1. Icons instead of emoji** on Learning (progress, phrases, categories). Use `components/Icons.tsx`, and draw missing ones in the same line style.
- [ ] **P2. Zomi Language article** gets the same `PageBand` as other pages, and a contents list that stays beside the text on wide screens.
- [ ] **P3. Workspace.** One heading style for all cards. Show the row of counters only when at least one is above zero.
- [ ] **P4. Literature home, "Siamsil in numbers".** When the API is unreachable it shows the single word "Recorded". Hide the panel instead.
- [ ] **P5. Library cards.** Long labels such as "Planned collection" break into two lines beside the category. Give the label its own line.
- [ ] **P6. Learning.** Move its styles from `app/globals.css` into `LearningClient.module.css` with the approved variables. This is the pattern for the pages in A2.

## Service quality

- [ ] **S1. Test what production runs.** The Dockerfiles use Python 3.15 and Node 26; CI uses 3.12 and 22. Raise the versions in `.github/workflows/` to match, keep the job names unchanged (branch rules use them), and update `@types/node`.
- [ ] **S2. Keep good pages during an outage.** `/learning`, `/learning/courses` and `/literature` are saved for a minute. When the API is down at that moment, the saved page is replaced by "Can't reach Siamsil". Read the revalidation guide in `node_modules/next/dist/docs/`, then keep the last good copy: throw while revalidating and handle the first build separately. Test by stopping the API while the site runs.
- [ ] **S3. Limits on every lookup route.** Use `rate_limited` on the dictionary, words and Bible routes with a higher allowance than translate (a Bible page makes about five calls). Pass the visitor's address from the server-rendered dictionary and Bible pages, as Translate does.
- [ ] **S4. Smaller health answer.** `/health` and `/health/ready` should report status, not file locations. Check `backend/scripts/check_release.py` still works.
- [ ] **S5. Request size.** Refuse API request bodies above 64 KB with a 413 in `http_contract.py`. Check the speech upload route first, in case it needs more.
- [ ] **S6. Dependency updates.** Work through the open Dependabot pull requests. Patch and minor versions first. Major versions (`transformers` 5, and wide jumps such as SQLAlchemy 2.1) get a pull request each. The owner merges.
- [ ] **S7. Python lint.** Add `ruff` with the rules `E9,F,B` to `requirements-dev.txt` and CI, and fix what it finds (about 25 small items).

## Architect (use a more capable model)

- [ ] **A1. Script policy.** Add a Content-Security-Policy that limits scripts on public pages. Start in report-only mode. Compare hashes made at build time with one-time codes, which would make every page render on request.
- [ ] **A2. One set of design variables.** Move the variables into one file, replace the old names page by page, then delete the old layers (`siamsil-theme.css`, `siamsil-home.css`, `monochrome.css`). Start after P6. `look:compare` must show no change at each step.
- [ ] **A3. Accounts.** Before building sign-in, settle the design in `docs/PUBLIC_ACCOUNTS_SUBSCRIPTIONS_PLAN.md`, including moving device-only data and deleting an account.

## Owner decisions

- [ ] **O1. Company name.** Church Hub shows "Siamsil Technologies, Inc." in its title, footer and printed statements; the rest of the site does not use "Inc." Confirm the registered name.
- [ ] **O2. Privacy, terms and accessibility pages.** The site has none. A draft can be prepared from what the site really does; the owner approves the text before it is published.
- [ ] **O3. HTTPS only.** Allow a header that tells browsers to use only HTTPS for siamsil.org. It is hard to undo quickly, so it starts with one day.
