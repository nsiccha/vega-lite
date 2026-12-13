# AlgebraOfVega browser build

This distribution branch carries the Vega-Lite browser bundle used by
AlgebraOfVega. The source branch is `nn/region-selection`.

- Source commit: `124fcc0198caadab6d9368084007ae1d2ec132e4`
- Previous maintained source: `db9e0d106540096830f2af7ec1cc1454439e68f3`
- Upstream: `3b5f5d4c3f084420d8abbbfc7a8dd5bdbf7b1adc` (Vega-Lite 6.5.0 plus
  region selections, [vega/vega-lite#9723](https://github.com/vega/vega-lite/pull/9723)),
  merged in `e65f553d3da61bd19356e838216bcfd913307fa8`
- Toolchain: Node 26.14.0, npm 11.21.3
- Build: `npm ci --no-audit --no-fund --ignore-scripts`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `b15525d9b77b089fdb17ee48ae8c67f83eb4f3645db5da0fda1fb126b5b9e4f5`

The source adds upstream's region (lasso) selections to the maintained
compiler and starts the brush of a region selection with empty path data.
Upstream's fallback value `[]` is not valid SVG path data: browsers report an
error for it and an exported SVG carries `d="[]"`. The continuous fill/stroke
legend, literal-field and conditional colour legend repairs are retained. The
bundle and source map are unmodified Rollup output.

Validation: 3,434 unit tests, 3,289 example/schema tests, TypeScript checking,
the lint and format checks and 65 browser runtime tests passed (1 skipped by
the upstream suite). The regenerated schema equals the checked-in one and all
636 compiled examples match the compiler output under `TZ=America/Los_Angeles`.
With AlgebraOfVega's published Vega 6.4.0, both the browser bundle and the ES
module built for vl-convert pass the paint legend, disabled guide, literal
field, regression and loess cases, and a pointer lasso selects the enclosed
point and clears again with valid path data throughout.
