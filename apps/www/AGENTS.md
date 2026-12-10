# AGENTS.md — apps/www

Scope: the private StackNext marketing website. Read the root
[`AGENTS.md`](../../AGENTS.md) first; repository-wide rules still apply.
Design direction lives in [DESIGN.md](DESIGN.md); run/deploy notes live in
[README.md](README.md).

## What this app is

A private Next.js App Router site with the landing page plus `/privacy`,
`/license`, `/limitations` and `/changelog`. It is not published from this
repository and is not part of the StackNext runtime.

## Rules

- Do not add third-party analytics, remote fonts, tracking pixels or
  client-side requests to external services.
- Product claims must match the supported surface in
  [`apps/docs/limitations.mdx`](../docs/limitations.mdx) and the root
  `AGENTS.md`. Do not imply production, Edge, Pages Router or cloud support.
- Links to product documentation point at `apps/docs/` paths through
  `content/site.ts`. Keep those URLs stable.
- `content/changelog.generated.ts` is generated from the root `CHANGELOG.md` by
  `scripts/sync-changelog.mjs`. Never edit it by hand; run
  `pnpm changelog:sync`.
- `NEXT_PUBLIC_SITE_URL` is optional. Without it the build omits the canonical
  origin, sitemap entries and absolute social-image tags instead of inventing a
  domain. Never hard-code a deployment host.
- SEO metadata goes through `content/metadata.ts`. Add every new public route to
  `app/sitemap.ts` and declare its canonical `path` through `pageMetadata()`.
- `content/structured-data.ts` owns the JSON-LD. Structured data must describe
  content that is visible on the page; do not add types, ratings or offers to
  chase rich results.
- Social cards come from `app/og/[...slug]/route.tsx`, with copy in
  `content/og.ts`. Add a card for every public route and keep it aligned with
  the route's visible content and metadata. Nested routes use slash-separated
  keys. `pageMetadata()` only links the image when `NEXT_PUBLIC_SITE_URL` is
  set.
- Keep the dark/light paper-and-ink design system and existing brand assets
  consistent. Do not introduce a second product name, logo or accent colour.
  The tokens, typography and component rules are in [DESIGN.md](DESIGN.md).
- Styles: Tailwind first, in the components (`app/globals.css` is the
  Tailwind entry, with `dark:` bound to `html[data-theme='dark']`). Page
  chrome (header, hero, sections, FAQ, footer, install command) is
  Tailwind utilities only. The remaining CSS is fonts/tokens plus the
  dashboard-preview mock system, in focused modules under `app/styles/`,
  imported in cascade order by the barrel `app/landing.css`. Never
  reintroduce per-page CSS for chrome or a single monolith stylesheet;
  keep each remaining module focused and under roughly 700 lines.
  Relative `url(...)` paths resolve from the module's directory.
- Dark mode changes colours only: identical geometry, radius and shadow
  shapes in both themes, with soft low-contrast dark borders. See the
  token table and nav-pill rules in [DESIGN.md](DESIGN.md).
- Copy follows the anti-slop rules in [DESIGN.md](DESIGN.md): no em dashes
  in rendered copy, no buzzwords or borrowed aphorism headlines, every
  claim evidenced and within the supported surface above.

## Verification

```bash
pnpm --filter @stacknext/www typecheck
pnpm --filter @stacknext/www build
pnpm check:docs
```

Run `pnpm --filter @stacknext/www dev` on `http://127.0.0.1:4403` for a visual
check. Do not add generated `.next` output or local build artifacts to commits.
