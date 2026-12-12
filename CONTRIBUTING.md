# Contributing to IGFocus

Thanks for your interest. IGFocus is maintained solo, so clear, focused
contributions are the fastest to review and merge.

## Before you start

- For bugs, open an issue first with the page, browser and IGFocus version.
  Instagram changes its DOM often; a precise report is usually half the fix.
- For larger features, open a feature request first so we can agree on scope
  before you invest time in code.
- Security issues must not be filed publicly - see [SECURITY.md](SECURITY.md).

## Development setup

Requires Node 20.12+ (an `.nvmrc` is included).

```bash
nvm use
npm install
npm run dev          # Chrome with the extension loaded, HMR enabled
npm run dev:firefox  # Firefox
```

## Making changes

- Features are declared as data in `src/config/features.ts`; the popup UI is
  derived from that declaration. See `docs/ENGINEERING.md` for the
  architecture and the reasoning behind it.
- Keep changes minimal and scoped to one concern per pull request.
- Match the existing code style: TypeScript strict, no new dependencies
  without discussion.
- Privacy is a hard constraint: no analytics, no network requests of the
  extension's own, no new permissions without a clear justification, and
  optional permissions requested only when a feature is first enabled.

## Checks

Every pull request must pass:

```bash
npm run check   # typecheck + all check suites
npm run build
npm run build:firefox
```

If your change touches behaviour covered by a check suite in `tools/`,
extend that suite; new behaviour should come with a check of its own.

## Licensing

By contributing, you agree that your contribution is licensed under the
[GNU Affero General Public License v3.0](LICENSE), the same license as the
project.
