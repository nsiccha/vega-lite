# AlgebraOfVega browser build

This branch carries the Vega-Lite browser bundle used by AlgebraOfVega. Each
build commit joins the previous build and the compiler source it was built
from.

- Source commit: `2858b6506d9620a47ac280a251ae47490ff0f221`
- Previous maintained source: `96cacea8f2937d40b018c5b8b570fe5458f90764`
- Upstream: `4ef2b301858d2a94ba31dda175fe3545bb356086` (Vega-Lite 6.5.0 plus
  region selections and the schema update for conditional datum encodings),
  merged in `d00bea268e2061626a7db230444ef1e21a03444a`
- Toolchain: Node 26.14.0, npm 11.21.3
- Build: `npm ci --no-audit --no-fund --ignore-scripts`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `35ff4a7bca64eba610bdfbf3d284ffe4611cb7a747dbcb8d98b527e86d281125`

Default argmax and argmin titles now display both field names without
reference escapes. For example, a chart of the field `a.b` at the highest
value of `c.d` reads “a.b for max c.d”. The fields still use their original
references for data lookups. Region selections, the empty region path, the continuous fill/stroke
legend, literal-field, flatten and conditional colour legend repairs are retained. The
bundle and source map are unmodified Rollup output.

Validation: 3,461 unit tests, 3,291 example/schema tests, TypeScript checking,
the lint and format checks and 65 browser runtime tests passed (1 skipped by
the upstream suite). The regenerated schema equals the checked-in one and all
636 compiled examples match the compiler output under `TZ=America/Los_Angeles`.
With AlgebraOfVega's published Vega 6.4.0, both the browser bundle and the ES
module built for vl-convert pass the paint legend, disabled guide, literal
field, flatten, regression and loess cases, and a pointer lasso selects the
enclosed point and clears again with valid path data throughout. The default
axis titles and point descriptions of argmax and argmin display both names
without escapes. The previous build retains an extra backslash in all four
verbal and functional titles.
