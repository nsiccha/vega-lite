import {field, parse, View} from 'vega';
import {splitAccessPath} from 'vega-util';
import {defaultTitleFormatter} from '../../src/channeldef.js';
import {compile} from '../../src/compile/compile.js';
import {TopLevelSpec} from '../../src/spec/index.js';
import {replacePathInField} from '../../src/util.js';

const literalNames = ['a.b', 'a\\b', 'a\\.b', 'a\\\\.b', 'a[0]', 'a"b', "a'b", 'a\nb', 'a\tb'];
const escapeField = (name: string) => name.replace(/[\\.[\]'"]/g, '\\$&');

async function render(spec: TopLevelSpec) {
  const compiled = compile(spec).spec;
  const view = new View(parse(compiled), {renderer: 'none'});
  try {
    await view.runAsync();
    const marks: any[] = [];
    const visit = (item: any) => {
      if (item.mark?.role === 'mark' && item.mark.marktype !== 'group') marks.push(item);
      for (const child of item.items ?? []) visit(child);
    };
    visit((view.scenegraph() as any).root);
    return {compiled, marks, svg: await view.toSVG()};
  } finally {
    view.finalize();
  }
}

describe('literal field names', () => {
  it.each(['plain', 'functional', 'verbal'] as const)(
    'decodes %s titles without changing nested notation',
    (fieldTitle) => {
      expect(defaultTitleFormatter({field: 'ranges[0]'}, {fieldTitle})).toBe('ranges[0]');
      expect(defaultTitleFormatter({field: escapeField('a\\.b[0]')}, {fieldTitle})).toBe('a\\.b[0]');
    },
  );

  it.each(literalNames)('round trips the accessor for %j', (name) => {
    const reference = replacePathInField(escapeField(name));
    expect(splitAccessPath(reference)).toEqual([name]);
    expect(field(reference)({[name]: 7})).toBe(7);
  });

  it.each(literalNames)('renders positions, tooltip and description for %j', async (name) => {
    const {compiled, marks, svg} = await render({
      data: {
        values: [
          {[name]: 1, y: 3},
          {[name]: 2, y: 4},
        ],
      },
      mark: {type: 'point', tooltip: true},
      encoding: {
        x: {field: escapeField(name), type: 'quantitative'},
        y: {field: 'y', type: 'quantitative'},
      },
    });
    expect(marks).toHaveLength(2);
    for (const item of marks) {
      expect(Number.isFinite(item.x) && Number.isFinite(item.y)).toBe(true);
      expect(item.tooltip[name]).toBe(String(item.datum[name]));
      expect(item.description).toBe(`${name}: ${item.datum[name]}; y: ${item.datum.y}`);
    }
    expect(compiled.axes.find((axis) => axis.title)?.title).toBe(name);
    expect(svg).toContain('role-mark');
  });

  it.each([false, true])('preserves explicit title text with tooltip filtering=%s', async (filtered) => {
    const title = 'a\\b "quoted"\nnext';
    const {marks} = await render({
      data: {values: [{x: 1}, {x: 2}]},
      mark: 'point',
      encoding: {
        x: {field: 'x', type: 'quantitative', title, ...(filtered ? {tooltip: false} : {})},
        tooltip: [{field: 'x', type: 'quantitative', title, ...(filtered ? {filter: {gt: 1}} : {})}],
      },
    });
    expect(marks[1].tooltip).toEqual({[title]: '2'});
    expect(marks[1].description).toBe(`${title}: 2`);
    expect(marks[0].tooltip).toEqual(filtered ? null : {[title]: '1'});
  });

  it.each(literalNames)('reads a nominal tooltip and description from %j', async (name) => {
    const {marks} = await render({
      data: {values: [{[name]: ['first', 'second']}]},
      mark: {type: 'point', tooltip: true},
      encoding: {color: {field: escapeField(name), type: 'nominal'}},
    });
    expect(marks).toHaveLength(1);
    expect(marks[0].tooltip).toEqual({[name]: 'first\nsecond'});
    expect(marks[0].description).toBe(`${name}: first second`);
  });

  it.each(['regression', 'loess'] as const)('%s defaults to literal output keys', async (transform) => {
    const x = 'x.y';
    const y = 'value[0]';
    const {marks} = await render({
      data: {values: [1, 2, 3].map((v) => ({[x]: v, [y]: 2 * v}))},
      transform: [{[transform]: escapeField(y), on: escapeField(x)}] as any,
      mark: 'point',
      encoding: {x: {field: escapeField(x), type: 'quantitative'}, y: {field: escapeField(y), type: 'quantitative'}},
    });
    expect(marks.length).toBeGreaterThan(1);
    for (const item of marks) {
      expect(Number.isFinite(item.x) && Number.isFinite(item.y)).toBe(true);
      expect(item.datum[y]).toBeCloseTo(2 * item.datum[x]);
    }
  });

  it.each(literalNames)('flatten defaults to the literal output key for %j', async (name) => {
    const {marks} = await render({
      data: {
        values: [
          {[name]: [1, 2], y: 3},
          {[name]: [3], y: 4},
        ],
      },
      transform: [{flatten: [escapeField(name)]}],
      mark: 'point',
      encoding: {
        x: {field: escapeField(name), type: 'quantitative'},
        y: {field: 'y', type: 'quantitative'},
      },
    });
    expect(marks.map((item) => item.datum[name])).toEqual([1, 2, 3]);
    expect(marks.every((item) => Number.isFinite(item.x) && Number.isFinite(item.y))).toBe(true);
    expect(new Set(marks.map((item) => item.x)).size).toBe(3);
  });

  it('flatten keeps nested inputs and explicit output names', async () => {
    for (const as of [undefined, ['value']]) {
      const {marks} = await render({
        data: {
          values: [
            {nested: {values: [1, 2]}, y: 3},
            {nested: {values: [3]}, y: 4},
          ],
        },
        transform: [{flatten: ['nested.values'], ...(as ? {as} : {})}],
        mark: 'point',
        encoding: {
          x: {field: as ? 'value' : 'nested\\.values', type: 'quantitative'},
          y: {field: 'y', type: 'quantitative'},
        },
      });
      expect(marks.map((item) => item.datum[as ? 'value' : 'nested.values'])).toEqual([1, 2, 3]);
      expect(marks.every((item) => Number.isFinite(item.x) && Number.isFinite(item.y))).toBe(true);
    }
  });

  it.each(['regression', 'loess'] as const)('%s keeps nested inputs and explicit output names', async (transform) => {
    const x = 'output\\.x';
    const y = 'output"y';
    const {marks} = await render({
      data: {values: [1, 2, 3].map((v) => ({input: {x: v, y: 2 * v}}))},
      transform: [{[transform]: 'input.y', on: 'input.x', as: [x, y]}] as any,
      mark: 'point',
      encoding: {x: {field: escapeField(x), type: 'quantitative'}, y: {field: escapeField(y), type: 'quantitative'}},
    });
    expect(marks.length).toBeGreaterThan(1);
    for (const item of marks) {
      expect(Number.isFinite(item.x) && Number.isFinite(item.y)).toBe(true);
      expect(item.datum[y]).toBeCloseTo(2 * item.datum[x]);
    }
  });
});
