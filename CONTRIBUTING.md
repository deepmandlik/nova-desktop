# Contributing

## Branches
- `main` is always releasable. PR only, CI green, squash merge.
- `feat/<short-name>`, `fix/<short-name>`, `chore/…`, `docs/…`, `ci/…`, `refactor/…` — short-lived.
- `release/x.y` to stabilise a release; `hotfix/x.y.z-<name>` from a tag.
- Changes to `engine/nova_engine/risk.py`, order placing or the account lock need two approvals.

## Commits — Conventional Commits
```
<type>(<scope>): <summary, imperative, ≤ 72 chars>
types:  feat fix perf refactor test docs chore ci build revert
scopes: ui engine risk broker mcp brain auth storage release
```
`BREAKING CHANGE:` in the footer means a major bump.

## Releases
Push a tag `vX.Y.Z` → `release.yml` builds the arm64 DMG, signs and notarizes when the Apple secrets exist,
and attaches it to a GitHub Release.

## Rules
- Never use real money or real broker tokens in development. Paper and sandboxes only.
- Never commit keys, tokens or anyone's portfolio data.
