# DESIGN.md — apps/www

The StackNext website design system: one paper-and-ink identity for the
landing page and the content pages (`/privacy`, `/license`, `/limitations`,
`/changelog`). For working rules see [AGENTS.md](AGENTS.md); for running the
site see [README.md](README.md). The repository-wide contract is the root
[AGENTS.md](../../AGENTS.md).

Design read: a local-first developer tool site for Next.js developers, in a
restrained paper-and-ink editorial language. Dial: ENERGY 2 / RHYTHM 2 /
MOTION 1.

## Identity

- Monochrome paper and ink in both themes. No second accent colour, no
  gradients-as-decoration. Colour comes from the product UI mocks only
  (for example the Claude Code terminal depiction), never from site chrome.
- Hairline frame: content sits in a centered column (`80rem`) with 1px
  vertical rules at the frame edges and horizontal rules between sections.
- The product itself is the visual: dashboard preview mocks and the MCP
  terminal transcript, not stock illustration.

## Tokens

Defined in `app/styles/foundations.css` (`:root` and
`html[data-theme='dark']`), consumed as CSS variables everywhere:

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--landing-paper` | `#ffffff` | `#111111` | Page/frame background |
| `--landing-outer` | `#fafafa` | `#0a0a0a` | Page backdrop outside the frame |
| `--landing-ink` | `#232323` | `#f4f4f4` | Primary text and filled controls |
| `--landing-muted` | `#666666` | `#a3a3a3` | Body copy |
| `--landing-faint` | `#737373` | `#8f8f8f` | Secondary labels, timestamps |
| `--landing-line` | `#e5e5e5` | `#202020` | Hairlines, dividers, grid rules |
| `--landing-line-soft` | `#ededed` | `#1b1b1b` | Section separators |
| `--landing-line-2` | `#dedede` | `#2b2b2b` | Stronger borders, raised fills |
| `--landing-secondary` | `#f3f3f3` | `#1c1c1c` | Raised surfaces, code chips |
| `--landing-secondary-ink` | `#484848` | `#d4d4d4` | Text on secondary surfaces |

Theme rule: **dark mode changes colours only.** Geometry, radius, borders
widths and shadow shapes are identical in both themes; only fill, border,
text and shadow colours swap. Dark borders stay soft (low contrast against
the dark paper) — never introduce a bright outline that only exists in dark.

Tailwind theme tokens live in `app/globals.css` (`--color-*`, `--font-*`
from the `geist` package). Landing components prefer that theme plus
arbitrary `var(--landing-*)` values over new hex literals.

## Typography

All fonts are local (no remote fonts, per [AGENTS.md](AGENTS.md)):

- **JetBrains Mono Variable** — the brand voice: hero title (700, tight
  tracking), nav and footer wordmarks (700), and all code/terminal text.
  Mono is the identity motif; it signals "developer tool" before any word
  is read.
- **Inter Variable** — body copy and section headings (via
  `--font-sans` on `.landing-page`).
- Both fonts load via `next/font/local` in `app/layout.tsx` (`swap`
  display, preloaded, metric-adjusted fallbacks) — do not reintroduce
  manual `@font-face` blocks or unused font packages.

## Components

- **Nav pills** (theme toggle, GitHub Star, Install): one shared design
  sized like the Copy setup prompt button — 42px tall, 12px radius,
  14px inline padding, Inter 13px semibold with tight leading, inset
  top highlight plus the layered drop shadow. Fill, border and text use
  the ink/paper tokens (`--landing-ink` fill and border, `--landing-paper`
  text), so they are dark pills in light mode and light pills in dark
  mode with identical geometry. Hover/active mix the ink 88% toward the
  paper. Under 540px they shrink to 32px tall, 9px radius, 12px text.
- **Primary buttons** outside the nav keep the ported gofunc layered
  shadow, with gofunc's dark shadow colours in dark mode.
- **Segmented tabs** (install manager, MCP client): secondary-surface
  track, active pill is the raised surface (`paper` in light,
  `--landing-line-2` in dark) with ink text.
- **Code/command lines**: raised surface fill with a 1px line ring, mono
  text, copy button at the right edge.
- **MCP terminal mock**: a fixed-dark terminal window (`#0d0d0d`) in both
  themes, because it depicts Claude Code's terminal UI — `❯` prompts,
  `⏺` tool calls with `⎿` results, thinking/worked lines, and an input
  box with status row. Claude orange (`#d97757`) appears only inside this
  depiction and in the Claude Code mark.

## Layout

- Landing page: centered hero (mono title, setup prompt, install command),
  dashboard preview + three feature cards, MCP section (numbered steps
  beside the terminal mock), FAQ accordion.
- Content pages follow gofunc's policy layout: sibling-page nav
  (Privacy / License / Limitations / Changelog, current page marked),
  38px medium title, "Updated {date}. {lede}" opening line, single
  `760px` column, 15px/1.8 prose, 18px headings, ink underlined links.
- Sections are separated by hairlines, not alternating backgrounds.

## Copy rules

Anti-slop applies to all site copy (see the `antislop` skill):

- No em dashes anywhere in rendered copy; use commas, periods or colons.
- No buzzwords (`seamless`, `powerful`, `effortless`, `unlock`, …) and no
  aphorism headlines copied from other products. Headlines state the
  concrete benefit: “Traced locally.”, “Slow spans and repeated queries,
  compared across runs.”
- Every claim must match the supported surface in
  `apps/docs/limitations.mdx` and the root `AGENTS.md`. No fabricated
  statistics, testimonials, or compliance/performance claims.
- Name the actor in every sentence where one exists ("StackNext records…",
  "Coding agents read…"). Prefer specific detail over summarising adjectives.

## Code organisation

Tailwind first: page chrome styles (header, hero, sections, FAQ, footer,
install command, content pages) are Tailwind utilities in the components.
`app/globals.css` is the Tailwind entry and binds the `dark:` variant to
`html[data-theme='dark']`; shared class strings live in
`components/styles.ts`. Dark mode is expressed with `dark:` utilities in
the component, never with separate dark stylesheets.

The one remaining CSS system is the dashboard preview mock — a scaled
replica of the real dashboard shell whose selectors and states Tailwind
cannot express cleanly. It lives in focused modules under `app/styles/`,
imported in cascade order by the barrel `app/landing.css`:

| File | Contents |
| --- | --- |
| `foundations.css` | Local `@font-face` declarations and theme tokens |
| `preview-shell.css` | Dashboard preview shell |
| `preview-pages.css` | Preview inner pages, diagnostics |
| `preview-widgets.css` | Preview widgets, scaled rendering |

Never reintroduce a single monolith stylesheet: keep each module focused
and under roughly 700 lines, and keep the barrel import order stable
(it is the cascade order). Relative `url(...)` assets in a module resolve
relative to that module's directory.
