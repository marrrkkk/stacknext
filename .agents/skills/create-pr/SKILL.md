---
name: create-pr
description: Create small, focused commits and one focused pull request for a change in this repository, with a Conventional Commits PR title, filled PR template, and the full verification gate. Use when asked to commit changes, open/create a PR, or land a finished change.
license: MIT
metadata:
  version: "1.0.0"
  author: StackNext contributors
---

# Create PR

Land one focused change per PR, in small commits, with the title doing the
work a squash-merge commit will do later. Shared rules live in
[../../rules/conventions.md](../../rules/conventions.md); this skill is the
procedure. The root [AGENTS.md](../../../AGENTS.md) is the full contract.

## Size discipline (non-negotiable)

- One PR = one concern. Runtime, docs-only, and pure-refactor changes are
  separate PRs unless the refactor is required for the behaviour change.
- Small commits: each commit is one logical step a reviewer can revert on
  its own (for example: schema → migration → call sites → tests → docs, not
  one mega-diff).
- Aim under ~400 changed lines excluding generated files, lockfiles and
  snapshots. If the change cannot fit, split it before opening the PR; if
  it genuinely cannot split, say why in the PR body.
- Never commit `dist`, `.next`, `.stacknext`, `release/`, logs, local
  databases, secrets, or hand-edited generated files.

## Procedure

1. **Review your own diff first.** `git status`, `git diff --stat`, then read
   the full diff. Remove unrelated changes, debug output, and artifacts.
   Run the `reviewer` skill pass mentally against conventions.md.
2. **Update the surfaces the change touches**, in the same PR:
   - Canonical docs for the area (`packages/<pkg>/docs/`, root `docs/`,
     `apps/docs/`, or `apps/www/DESIGN.md`) — never copy between surfaces.
   - `CHANGELOG.md` `[Unreleased]` entry for user-visible changes, Keep a
     Changelog groups, no nested lists/fenced blocks/relative links.
   - Tests covering the change (real transport/fixtures over mocks where
     the new behaviour crosses a boundary).
3. **Sync generated files** when their inputs changed, by running the
   documented commands only (`pnpm docs:sync`, `pnpm changelog:sync`) —
   never hand-edit generated output.
4. **Verify.** Default gate from the repo root, plus surface-specific
   checks per conventions.md ("Verification gate"):

   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm build
   pnpm check:docs
   ```

   Record exact commands and results. If a check cannot run, say so in the
   PR body; never claim it passed.
5. **Commit small.** Stage by logical unit (`git add -p` when the working
   tree mixes concerns) and commit each unit with its own message. Branch
   commit messages should still be sensible, but the PR title is the
   squash commit — it must be valid on its own (next step).
6. **Title the PR as the squash commit:**

   ```text
   <type>(<scope>)!: <imperative summary>
   ```

   Types: `feat`, `fix`, `perf`, `revert`, `docs`, `test`, `chore`, `ci`,
   `build`, `refactor`. Scope preferred (`cli`, `core`, `dashboard`, `docs`,
   `release`, `www`). Imperative mood, lowercase after the colon, no
   trailing period, ≤72 characters. Add `!` or a `BREAKING CHANGE:` footer
   for incompatible changes. Release impact: `feat` → minor; `fix`/`perf`/
   `revert` → patch; breaking → minor before 1.0.0, major after; others do
   not release. Use `Release-As: x.y.z` only when the derived version is
   wrong. See conventions.md for examples.
7. **Open one PR** from the branch with `gh pr create`, filling
   `.github/pull_request_template.md` completely: summary (problem +
   change), type checkboxes, verification commands *and results* with the
   conditional boxes ticked honestly, compatibility/privacy implications,
   checks that could not run, and follow-up work.
8. **Report back**: PR number/URL, exact title, commits included, size
   (files/lines), verification results, and anything left for follow-up.
   Do not merge unless the user asks.
