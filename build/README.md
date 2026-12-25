# AlgebraOfVega browser build

This branch carries the Vega-Lite browser bundle used by AlgebraOfVega. Each
build commit joins the previous build and the compiler source it was built
from.

- Source commit: `a01ac3d4e12480d7bf79f9cb928b276e81f16de1`
- Previous maintained source: `2858b6506d9620a47ac280a251ae47490ff0f221`
- Upstream: `4ef2b301858d2a94ba31dda175fe3545bb356086` (Vega-Lite 6.5.0 plus
  region selections and the schema update for conditional datum encodings)
- Toolchain: Node 26.14.0, npm 11.21.3
- Build: `npm ci --no-audit --no-fund --ignore-scripts`, then `npm run build`
- `vega-lite.min.js` SHA-256:
  `f9d7040d2a13858b9d4392b3691aa6c08d64cc1f4ed750bcbcb26f1f47fa49e7`

A facet cell with its own discrete scale and a step is as high (or wide) as the
categories on that scale need. Rows of other layers and rows that a filter
drops no longer count, and the category field may have dots, brackets, quotes
or backslashes in its name. Selections, marks without a position and colour
bars in such a facet no longer fail. Cells of a facet inside of another facet
are still sized by all of their rows. The earlier repairs are retained: region
selections, the empty region path, the continuous fill/stroke legend, literal
fields, flatten, conditional colour legends, and argmax and argmin titles. The
bundle and source map are unmodified Rollup output.

Validation: 3,497 unit tests, 3,291 example/schema tests, TypeScript checking,
the lint and format checks and 65 browser runtime tests passed (1 skipped by
the upstream suite). Of the 636 examples, four compile to different Vega under
`TZ=America/Los_Angeles`, and their SVG drawings are identical. With
AlgebraOfVega's published Vega 6.4.0, 477 generated single facets all had the
cell sizes that their scales need, without an error. The previous build failed
for 264 of them and gave 166 a wrong size; the other 47 are drawn as before. In
Chrome, hovering picked the nearest point for all 18 points of a facet with a
reference layer, and a brush in one cell selected its values. The ES module
built for vl-convert compiles all 636 examples as the browser bundle does.
