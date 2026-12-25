import {changeset, parse, View} from 'vega';
import {compile} from '../../src/compile/compile.js';
import * as log from '../../src/log/index.js';
import {TopLevelSpec} from '../../src/spec/index.js';

const STEP = 20;

interface Cell {
  datum: any;
  width: number;
  height: number;
  /** The number of categories on the scales of this cell. */
  x?: number;
  y?: number;
  marks: any[];
}

/** Draws a chart and collects its facet cells and row and column headers. Any error of Vega fails the test. */
async function draw(spec: TopLevelSpec) {
  const compiled = compile(spec).spec;
  const errors: unknown[] = [];
  const logger: any = {error: (...args: unknown[]) => errors.push(args)};
  for (const level of ['level', 'warn', 'info', 'debug']) {
    logger[level] = () => logger;
  }
  const view = new View(parse(compiled), {renderer: 'none', logger});

  const collect = () => {
    const cells: Cell[] = [];
    const headers: {role: string; datum: any; width: number; height: number}[] = [];
    const gradients: any[] = [];
    const visit = (item: any, cell?: Cell) => {
      for (const mark of item.items ?? []) {
        if (mark.role === 'legend-gradient') {
          gradients.push(...mark.items);
        }
        for (const child of mark.items ?? []) {
          if (mark.marktype !== 'group') {
            if (mark.role === 'mark') {
              cell?.marks.push(child);
            }
            continue;
          }
          if (['row-header', 'column-header'].includes(mark.role)) {
            headers.push({role: mark.role, datum: child.datum, width: child.width, height: child.height});
          }
          let inner = cell;
          if (/(^|_)cell$/.test(mark.name ?? '')) {
            const domain = (channel: 'x' | 'y') => {
              const name = Object.keys(child.context?.scales ?? {}).find((s) => s.endsWith(`child_${channel}`));
              return name && child.context.scales[name].value.domain().length;
            };
            inner = {
              datum: child.datum,
              width: child.width,
              height: child.height,
              x: domain('x'),
              y: domain('y'),
              marks: [],
            };
            cells.push(inner);
          }
          visit(child, inner);
        }
      }
    };
    visit((view.scenegraph() as any).root.items[0]);
    return {cells, headers, gradients};
  };

  await view.runAsync();
  expect(errors).toEqual([]);
  return {compiled, view, collect, ...collect()};
}

const heights = (cells: Cell[]) => cells.map(({height}) => height);
const steps = (...counts: number[]) => counts.map((n) => n * STEP);

// Panel A has 8 lines, B has 6 and C has 4.
const LINES = {A: 8, B: 6, C: 4};
const names = Object.keys(LINES) as (keyof typeof LINES)[];

function points(field = 'line', source = 'points') {
  return names.flatMap((name) =>
    Array.from({length: LINES[name]}, (_, i) => ({name, x: i, [field]: `line ${i}`, source})),
  );
}

// One reference value per panel, without a line.
const references = names.map((name) => ({name, x: 2, source: 'references'}));

const from = (source: string) => [{filter: `datum.source === '${source}'`}];
const x = {field: 'x', type: 'quantitative'} as const;
const y = {field: 'line', type: 'nominal'} as const;
const escapeField = (name: string) => name.replace(/[\\.[\]'"]/g, '\\$&');
const pointLayer = {transform: from('points'), mark: 'point', encoding: {x, y}} as const;
const ruleLayer = {transform: from('references'), mark: 'rule', encoding: {x}} as const;

function facetted(values: object[], layer: readonly object[], rest: object = {}): TopLevelSpec {
  return {
    data: {name: 'rows', values},
    facet: {row: {field: 'name'}},
    spec: {layer},
    resolve: {scale: {y: 'independent'}},
    ...rest,
  } as any;
}

describe('size of facet cells with their own categories', () => {
  it('does not count rows of a layer without the field', async () => {
    const {cells, headers} = await draw(facetted([...points(), ...references], [pointLayer, ruleLayer]));
    expect(heights(cells)).toEqual(steps(8, 6, 4));
    expect(cells.map((cell) => cell.y)).toEqual([8, 6, 4]);
    expect(headers.map((header) => header.height)).toEqual(steps(8, 6, 4));
  });

  it('does not count categories that a layer does not show', async () => {
    const others = [1, 2, 3].map((i) => ({name: 'A', x: i, line: `other ${i}`, source: 'references'}));
    const {cells} = await draw(facetted([...points(), ...others], [pointLayer, ruleLayer]));
    expect(heights(cells)).toEqual(steps(8, 6, 4));
  });

  it('counts null as a category if it is on the scale', async () => {
    const withNull = [...points(), {name: 'A', x: 1, line: null as string, source: 'points'}, ...references];
    const {cells} = await draw(facetted(withNull, [pointLayer, ruleLayer]));
    expect(heights(cells)).toEqual(steps(9, 6, 4));
    expect(cells[0].y).toBe(9);
  });

  it.each(['a.b', 'a[0]', "it's", 'a "b"', 'a\\b', 'a\\.b'])('reads the count of a field named %j', async (name) => {
    const layer = {...pointLayer, encoding: {x, y: {field: escapeField(name), type: 'nominal'}}};
    for (const [rows, layers] of [
      [points(name), [layer]],
      [
        [...points(name), ...references],
        [layer, ruleLayer],
      ],
    ]) {
      const {cells, headers} = await draw(facetted(rows, layers));
      expect(heights(cells)).toEqual(steps(8, 6, 4));
      expect(headers.map((header) => header.height)).toEqual(heights(cells));
    }
  });

  it('reads the count of a nested field', async () => {
    const nested = points().map(({line, ...row}) => ({...row, nested: {line}}));
    const {cells} = await draw({
      data: {values: nested},
      facet: {row: {field: 'name'}},
      spec: {mark: 'point', encoding: {x, y: {field: 'nested.line', type: 'nominal'}}},
      resolve: {scale: {y: 'independent'}},
    });
    expect(heights(cells)).toEqual(steps(8, 6, 4));
  });

  it('counts the categories of all layers once', async () => {
    const more = [
      {name: 'C', x: 1, line: 'line 0', source: 'ticks'},
      {name: 'C', x: 1, line: 'extra', source: 'ticks'},
    ];
    const ticks = {...pointLayer, transform: from('ticks'), mark: 'tick'};
    const layers = [pointLayer, ticks, ruleLayer];
    const {cells} = await draw(facetted([...points(), ...more, ...references], layers));
    expect(heights(cells)).toEqual(steps(8, 6, 5));
    expect(cells.map((cell) => cell.y)).toEqual([8, 6, 5]);
  });

  it('counts the categories of different fields together', async () => {
    const more = [
      {name: 'C', x: 1, other: 'line 0', source: 'ticks'},
      {name: 'C', x: 1, other: 'extra', source: 'ticks'},
    ];
    const ticks = {transform: from('ticks'), mark: 'tick', encoding: {x, y: {field: 'other', type: 'nominal'}}};
    const {cells} = await draw(facetted([...points(), ...more], [pointLayer, ticks]));
    expect(cells.map((cell) => cell.y)).toEqual([8, 6, 5]);
    expect(heights(cells)).toEqual(steps(8, 6, 5));
  });

  it('keeps the size of one category for a cell that has rows but no category', async () => {
    const {cells} = await draw(
      facetted([...points(), ...references, {name: 'D', x: 2, source: 'references'}], [pointLayer, ruleLayer]),
    );
    expect(heights(cells)).toEqual(steps(8, 6, 4, 1));
    // The rule in it is as high as the cell.
    expect(cells[3].marks.map((mark) => Math.abs(mark.y2 - mark.y))).toEqual([STEP]);
  });

  it('counts for crossed facets, whose headers are as high as the highest cell', async () => {
    const seasons = [...points(), ...references].flatMap((row) => [
      {...row, season: 'Spring'},
      {...row, season: 'Summer'},
    ]);
    const fewer = seasons.filter((row) => !(row.season === 'Summer' && row.name === 'A' && row.x > 4));
    const {cells, headers} = await draw(
      facetted(fewer, [pointLayer, ruleLayer], {facet: {row: {field: 'name'}, column: {field: 'season'}}}),
    );
    const size = (name: string, season: string) =>
      cells.find(({datum}) => datum.name === name && datum.season === season).height;
    expect(names.map((name) => size(name, 'Spring'))).toEqual(steps(8, 6, 4));
    expect(names.map((name) => size(name, 'Summer'))).toEqual(steps(5, 6, 4));
    expect(headers.filter(({role}) => role === 'row-header').map(({height}) => height)).toEqual(steps(8, 6, 4));
  });

  it('leaves a missing combination of a crossed facet empty', async () => {
    const rows = [...points(), ...references].map((row) => ({...row, season: row.name === 'A' ? 'Spring' : 'Summer'}));
    const {cells} = await draw(
      facetted(rows, [pointLayer, ruleLayer], {facet: {row: {field: 'name'}, column: {field: 'season'}}}),
    );
    expect(cells).toHaveLength(6);
    expect(heights(cells).sort((a, b) => a - b)).toEqual(steps(0, 0, 0, 4, 6, 8));
  });

  it('counts for wrapped facets and for columns', async () => {
    const rows = [...points(), ...references];
    const wrapped = await draw(facetted(rows, [pointLayer, ruleLayer], {facet: {field: 'name'}, columns: 2}));
    expect(heights(wrapped.cells)).toEqual(steps(8, 6, 4));

    const transposed = [
      {...pointLayer, encoding: {x: y, y: x}},
      {...ruleLayer, encoding: {y: x}},
    ];
    const {cells, headers} = await draw(
      facetted(rows, transposed, {facet: {column: {field: 'name'}}, resolve: {scale: {x: 'independent'}}}),
    );
    expect(cells.map((cell) => cell.width)).toEqual(steps(8, 6, 4));
    expect(headers.filter(({role}) => role === 'column-header').map(({width}) => width)).toEqual(steps(8, 6, 4));
  });

  it.each([
    [
      ['B', 'C', 'A'],
      [6, 4, 8],
    ],
    [{field: 'x', op: 'max', order: 'ascending'}, [4, 6, 8]],
    ['descending', [4, 6, 8]],
  ])('keeps the order of a facet sorted by %j', async (sort, counts) => {
    const rows = [...points(), ...references];
    const {cells} = await draw(facetted(rows, [pointLayer, ruleLayer], {facet: {row: {field: 'name', sort}}}));
    expect(heights(cells)).toEqual(steps(...counts));
  });

  it('tells the cells of a facet field that needs escapes apart', async () => {
    const rows = [...points(), ...references].map(({name, ...row}) => ({...row, 'the.name': name, 'b[0]': 'all'}));
    for (const facet of [{row: {field: 'the\\.name'}}, {row: {field: 'the\\.name'}, column: {field: 'b\\[0\\]'}}]) {
      const {cells} = await draw(facetted(rows, [pointLayer, ruleLayer], {facet}));
      expect(heights(cells)).toEqual(steps(8, 6, 4));
    }
  });

  it('counts for a binned facet', async () => {
    const rows = [...points(), ...references].map((row) => ({...row, value: 10 * names.indexOf(row.name) + 5}));
    const {cells} = await draw(
      facetted(rows, [pointLayer, ruleLayer], {facet: {row: {field: 'value', bin: {step: 10}}}}),
    );
    expect(heights(cells)).toEqual(steps(8, 6, 4));
  });

  it('counts categories that a layer computes', async () => {
    const layer = {
      ...pointLayer,
      transform: [...from('points'), {calculate: 'floor(datum.x / 2)', as: 'pair'}],
      encoding: {x, y: {field: 'pair', type: 'ordinal'}},
    };
    const {cells} = await draw(facetted([...points(), ...references], [layer, ruleLayer]));
    expect(cells.map((cell) => cell.y)).toEqual([4, 3, 2]);
    expect(heights(cells)).toEqual(steps(4, 3, 2));
  });

  it('counts categories of aggregated layers', async () => {
    const layer = {...pointLayer, mark: 'bar', encoding: {x: {aggregate: 'mean', field: 'x'}, y}};
    const {cells} = await draw(facetted([...points(), ...points(), ...references], [layer, ruleLayer]));
    expect(heights(cells)).toEqual(steps(8, 6, 4));
  });

  it('counts on the rows of the facet if a transform drops the fields that tell the cells apart', async () => {
    const layer = {
      transform: [...from('points'), {density: 'x', groupby: ['line'], extent: [0, 1], steps: 2}],
      mark: 'point',
      encoding: {x: {field: 'value', type: 'quantitative'}, y},
    };
    const {compiled, cells} = await draw(facetted(points(), [layer, pointLayer]));
    expect(heights(cells)).toEqual(steps(8, 6, 4));
    expect(compiled.data.map(({name}) => name)).not.toContain('child_y_categories');
  });

  it('counts for each facet of a concatenation', async () => {
    const {data, ...chart} = facetted([...points(), ...references], [pointLayer, ruleLayer]) as any;
    const {cells} = await draw({data, hconcat: [chart, chart]} as any);
    expect(heights(cells)).toEqual([...steps(8, 6, 4), ...steps(8, 6, 4)]);
  });

  it('draws nested facets', async () => {
    const seasons = points().flatMap((row) => [
      {...row, season: 'Spring'},
      {...row, season: 'Summer'},
    ]);
    const {cells} = await draw(
      facetted(seasons, [], {
        facet: {column: {field: 'season'}},
        spec: {
          facet: {row: {field: 'name'}},
          spec: {layer: [pointLayer]},
          resolve: {scale: {y: 'independent'}},
        },
        resolve: {},
      }),
    );
    expect(heights(cells.filter((cell) => cell.y))).toEqual([...steps(8, 6, 4), ...steps(8, 6, 4)]);
  });

  it('gives a cell with another facet in it no size', () => {
    const {marks} = compile(
      facetted(points(), [], {
        facet: {column: {field: 'source'}},
        spec: {facet: {row: {field: 'name'}}, spec: {mark: 'point', encoding: {x, y}}},
      }),
    ).spec;
    expect(marks.find(({name}) => name === 'cell')).not.toHaveProperty('signals');
  });

  it('follows rows that are added and removed later', async () => {
    const {view, collect} = await draw(facetted([...points(), ...references], [pointLayer, ruleLayer]));
    const added = ['line 0', 'new 1', 'new 2'].map((line) => ({name: 'C', x: 1, line, source: 'points'}));
    await view.change('rows', changeset().insert(added)).runAsync();
    expect(heights(collect().cells)).toEqual(steps(8, 6, 6));
    expect(collect().headers.map((header) => header.height)).toEqual(steps(8, 6, 6));

    const isLate = (row: any) => row.line?.startsWith('new') || (row.name === 'A' && row.x > 4);
    await view.change('rows', changeset().remove(isLate)).runAsync();
    expect(heights(collect().cells)).toEqual(steps(5, 6, 4));

    // More reference rows do not change a size.
    await view.change('rows', changeset().insert([...references])).runAsync();
    expect(heights(collect().cells)).toEqual(steps(5, 6, 4));
  });

  it('keeps the data as it was if the rows of the facet have the right count', () => {
    const {data, marks} = compile(facetted(points(), [{mark: 'point', encoding: {x, y}}])).spec;
    expect(data.map(({name}) => name)).toEqual(['rows', 'data_0', 'row_domain']);
    expect(marks.find(({name}) => name === 'cell').from).toEqual({
      facet: {
        name: 'facet',
        data: 'data_0',
        groupby: ['name'],
        aggregate: {fields: ['line'], ops: ['distinct'], as: ['distinct_line']},
      },
    });
  });

  it(
    'does not warn about layers with the same field',
    log.wrap((logger) => {
      compile(facetted(points(), [pointLayer, {...pointLayer, transform: from('ticks'), mark: 'tick'}]));
      expect(logger.warns).toEqual([]);
    }),
  );

  it(
    'warns once if it counts the first field only',
    log.wrap((logger) => {
      const density = [{density: 'x', groupby: ['other']}];
      const layer = {
        transform: density,
        mark: 'tick',
        encoding: {x: {field: 'value', type: 'quantitative'}, y: {...y, field: 'other'}},
      };
      compile(facetted(points(), [pointLayer, layer]));
      expect(logger.warns).toEqual([log.message.FACETED_INDEPENDENT_DIFFERENT_SOURCES]);
    }),
  );
});

describe('size of a facet cell for what is inside of it', () => {
  const color = {field: 'x', type: 'quantitative'} as const;

  it.each([
    ['a nearest point selection', {type: 'point', nearest: true, on: 'pointerover'}, undefined],
    ['an interval selection', 'interval', undefined],
    ['pan and zoom', {type: 'interval', encodings: ['x']}, 'scales'],
  ])('is defined for %s', async (_, select, bind) => {
    const params = [{name: 'pick', select, ...(bind ? {bind} : {})}];
    const unit = {params, mark: 'point', encoding: {x, y}};
    for (const spec of [unit, {layer: [unit, {mark: 'rule', encoding: {x}}]}]) {
      const {compiled, cells} = await draw(facetted(points(), [], {spec}));
      expect(heights(cells)).toEqual(steps(8, 6, 4));
      const {signals} = compiled.marks.find(({name}) => name === 'cell') as any;
      expect(signals[0].name).toBe('child_height');
      expect(JSON.stringify(signals)).not.toContain('distinct_');
    }
  });

  it('puts a mark without a position in the middle of its cell', async () => {
    const text = {transform: from('references'), mark: 'text', encoding: {x, text: {value: 'limit'}}};
    const {cells} = await draw(facetted([...points(), ...references], [pointLayer, text]));
    const texts = cells.map(({marks}) => marks.filter((mark) => mark.text === 'limit').map((mark) => mark.y));
    expect(texts).toEqual(steps(4, 3, 2).map((middle) => [middle]));
  });

  it('gives a legend for all cells its maximal length, and a legend in a cell the length of that cell', async () => {
    const layer = {...pointLayer, encoding: {x, y, color}};
    const shared = await draw(facetted(points(), [layer]));
    expect(shared.gradients.map(({height}) => height)).toEqual([200]);

    const own = await draw(facetted(points(), [layer], {resolve: {scale: {y: 'independent', color: 'independent'}}}));
    expect(own.gradients.map(({height}) => height)).toEqual([160, 120, 80]);
  });
});
