# AlgebraOfVega browser build

This distribution branch carries the Vega-Lite browser bundle used by
AlgebraOfVega. The source branch is `nn/continuous-paint-legends`.

- Source commit: `0878c99f5afba15e10b1a34ae1109273a5acfa0a`
- Upstream base: `2e892a15c227f72022c2d7c04135e375a1bdae04` (Vega-Lite 6.5.0)
- Toolchain: Node 24.21.0, npm 11.19.0
- Build: `npm ci --no-audit --no-fund`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `4611fc8f25a0331b39a581f6b9ff6ed9c9c99fd742f3ad1e502e5c10ede321c9`

The source change preserves continuous fill/stroke legends, isolates disabled
channels during guide assembly, and shares identical explicit continuous paint
scales. The bundle and source map are unmodified Rollup output.

Validation: 3,387 unit tests, 3,281 example/schema tests, TypeScript checking,
changed-source lint/format checks, and 56 browser runtime tests passed. One
existing browser runtime test is skipped by the upstream suite.
