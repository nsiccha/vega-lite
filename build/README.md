# AlgebraOfVega browser build

This distribution branch carries the Vega-Lite browser bundle used by
AlgebraOfVega. The source branch is `nn/literal-field-paths`.

- Source commit: `d5e46a1859151ae87189902cd5e3e4bf4f640d2e`
- Previous maintained source: `0878c99f5afba15e10b1a34ae1109273a5acfa0a`
- Upstream base: `2e892a15c227f72022c2d7c04135e375a1bdae04` (Vega-Lite 6.5.0)
- Toolchain: Node 24.21.0, npm 11.19.0
- Build: `npm ci --no-audit --no-fund`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `2a4c743a5556291f9f00e0c91c2003ad1c73e80a0994d58f55c97e1fc6c805cf`

The source preserves literal field names through path flattening, regression
and loess output defaults, and tooltip/ARIA expression generation. Display titles
decode field-reference escapes while retaining nested path notation. The prior
continuous fill/stroke legend repair is retained. The bundle and source map are
unmodified Rollup output.

Validation: 3,423 unit tests, 3,281 example/schema tests, TypeScript checking,
changed-source lint/format checks, and 56 browser runtime tests passed. All 634
compiled examples match the compiler output. One existing browser runtime test
is skipped by the upstream suite.
