# AlgebraOfVega browser build

This distribution branch carries the Vega-Lite browser bundle used by
AlgebraOfVega. The source branch is `nn/legend-conditional-color`.

- Source commit: `db9e0d106540096830f2af7ec1cc1454439e68f3`
- Previous maintained source: `d5e46a1859151ae87189902cd5e3e4bf4f640d2e`
- Upstream base: `2e892a15c227f72022c2d7c04135e375a1bdae04` (Vega-Lite 6.5.0)
- Toolchain: Node 26.14.0, npm 11.21.3
- Build: `npm ci --no-audit --no-fund`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `8c73a287da15ec1011d7c391a0e2c3ae92df7ce6ccd3734c956d4bf42d306da1`

The source keeps conditional colour rules (`config.scale.invalid` and value
conditions on field-encoded `color`/`fill`/`stroke` channels) from leaking into
unrelated symbol legends (`shape`, `size`, `strokeDash`, `strokeWidth`,
`opacity`), while preserving explicit symbol colours, `symbolBaseFillColor`,
unfilled transparent fills, colour legends, fixed and value-fallback colours,
and data mark rules. The prior continuous fill/stroke legend and literal-field
repairs are retained. The bundle and source map are unmodified Rollup output.

Validation: 3,429 unit tests, 3,281 example/schema tests, TypeScript checking,
changed-source lint/format checks, 56 active browser runtime tests, and 14
end-to-end browser bundle cases (28 checks) with AlgebraOfVega's published
Vega 6.4.0 passed. All 634 compiled examples match the compiler output under
`TZ=America/Los_Angeles`. One existing browser runtime test is skipped by the
upstream suite.
