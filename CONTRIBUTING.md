# Contributing to Lingua

Lingua v2 is built in parallel workstreams (UI, backend/SRS, database, testing). These rules keep the history readable and the main branch shippable.

## Branches

- `main` is always deployable.
- `v2/m1-strip-v1` is the integration branch for milestone M1. Feature PRs target it until it merges to `main`.
- Name branches `<type>/<short-topic>`, for example `feat/trace-card`, `fix/stroke-hint-timing`, `chore/ci`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <summary in the imperative, under 72 chars>

<why this change, what it affects>
```

Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `ci`, `build`.
Scopes: `trace`, `srs`, `db`, `seed`, `ui`, `auth`, `signs`, `deps`.

Commit early and often. One logical change per commit, so each one builds and can be reverted on its own.

## Pull requests

- Keep PRs small and focused: one feature or fix, ideally under ~400 changed lines (generated data and lockfiles excluded).
- Fill in the PR template: summary, why, screenshots for UI, test plan.
- Add a line to `CHANGELOG.md` under **Unreleased**.
- Open as draft while work is in progress; mark ready when CI is green.
- At least one review from another workstream before merging. Reviewers leave real comments: questions, risks, suggestions.
- Squash-merge, with the PR title as a conventional commit.

## Before you push

```bash
npm install
npx tsc --noEmit
npm run lint
npm run build
```

CI runs the same checks on every PR.

## Data and licensing

Stroke data, KanjiVG, KANJIDIC2 and JMdict files are share-alike. Keep them in their own folders (`public/stroke-data/`, `data/`) with their LICENSE files, and never mix them into app code.
