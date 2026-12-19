# AlgebraOfVega browser build

This branch carries the Vega-Lite browser bundle used by AlgebraOfVega. Each
build commit joins the previous build and the compiler source it was built
from.

- Source commit: `96cacea8f2937d40b018c5b8b570fe5458f90764`
- Previous maintained source: `124fcc0198caadab6d9368084007ae1d2ec132e4`
- Upstream: `3b5f5d4c3f084420d8abbbfc7a8dd5bdbf7b1adc` (Vega-Lite 6.5.0 plus
  region selections, [vega/vega-lite#9723](https://github.com/vega/vega-lite/pull/9723)),
  merged in `e65f553d3da61bd19356e838216bcfd913307fa8`
- Toolchain: Node 26.14.0, npm 11.21.3
- Build: `npm ci --no-audit --no-fund --ignore-scripts`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `530462eed69ada260f88543231669e8d61ea03fa31253069bdbf95a0d9d3ef67`

The source names the default outputs of a `flatten` transform after the field
its reference points to, as regression and loess already do. Before, the
output kept the backslashes of the reference: flattening a field whose name
contains a dot, bracket, quote or backslash left charts with the original
arrays. Region selections, the empty region path, the continuous fill/stroke
legend, literal-field and conditional colour legend repairs are retained. The
bundle and source map are unmodified Rollup output.

Validation: 3,445 unit tests, 3,289 example/schema tests, TypeScript checking,
the lint and format checks and 65 browser runtime tests passed (1 skipped by
the upstream suite). The regenerated schema equals the checked-in one and all
636 compiled examples match the compiler output under `TZ=America/Los_Angeles`.
With AlgebraOfVega's published Vega 6.4.0, both the browser bundle and the ES
module built for vl-convert pass the paint legend, disabled guide, literal
field, flatten, regression and loess cases, and a pointer lasso selects the
enclosed point and clears again with valid path data throughout. The previous
build fails the flatten case.
