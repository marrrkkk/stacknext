# .agents — project agent skills and rules

Contributor-facing agent configuration for this repository. The product
skill for StackNext *users* lives elsewhere on purpose — see below.

| Path | What |
| --- | --- |
| [skills/reviewer/SKILL.md](skills/reviewer/SKILL.md) | Review a diff, branch or PR against repo conventions |
| [skills/create-pr/SKILL.md](skills/create-pr/SKILL.md) | Create small, focused commits and one focused PR per change |
| [rules/conventions.md](rules/conventions.md) | Shared conventions both skills cite (hard rules, commits, sizes, verification) |

Connected from the root [AGENTS.md](../AGENTS.md) ("Agent skills" section),
which every coding agent in this repo reads first. The skills themselves
also point back to the nearest package `AGENTS.md` and to
[apps/www/DESIGN.md](../apps/www/DESIGN.md) for website work.

Not here, by design:

- `skills/stacknext-debugging/` (repo root) — the *product* Agent Skill
  shipped to users inside `@stacknext/cli`. Canonical source, edited there
  and synced at pack time; never hand-edit a generated copy.
- `.agents/skills/humanizer/` — a vendored third-party skill (see
  `skills-lock.json`); listed here only because it shares the directory.

New contributor skills go in `.agents/skills/<name>/SKILL.md` with
`name`/`description` frontmatter. Shared rules go in
`rules/conventions.md` so the skills never drift apart.
