import {parse, View} from 'vega';
import {compile} from '../../src/compile/compile.js';
import {TopLevelSpec} from '../../src/spec/index.js';

/** Returns the reference for a non-nested field with the given name. */
function escapeFieldName(name: string) {
  return name.replace(/[\\.[\]'"]/g, '\\$&');
}

/** Compiles and runs a spec, and returns the items of its marks. */
async function renderedMarks(spec: TopLevelSpec) {
  const view = new View(parse(compile(spec).spec), {renderer: 'none'});
  try {
    await view.runAsync();

    const marks: any[] = [];
    const walk = (item: any) => {
      if (item.mark?.role === 'mark' && item.mark.marktype !== 'group') {
        marks.push(item);
      }
      for (const child of item.items ?? []) {
        walk(child);
      }
    };
    walk((view.scenegraph() as any).root);
    return marks;
  } finally {
    view.finalize();
  }
}

describe('compile with field names that need escaping', () => {
  const names = ['a.b', 'a[0]', "a'b", 'a"b', 'a\\b', 'a\\.b', 'a\\\\b', 'a\nb'];

  it.each(names)('should position marks by the field named %j', async (name) => {
    const marks = await renderedMarks({
      data: {
        values: [
          {[name]: 1, b: 3},
          {[name]: 2, b: 4},
        ],
      },
      mark: {type: 'point', aria: false},
      encoding: {
        x: {field: escapeFieldName(name), type: 'quantitative'},
        y: {field: 'b', type: 'quantitative'},
      },
    });

    expect(marks.map((item) => item.datum[name])).toEqual([1, 2]);
    expect(marks.every((item) => Number.isFinite(item.x) && Number.isFinite(item.y))).toBe(true);
    expect(marks[0].x).not.toEqual(marks[1].x);
  });

  it.each(names)('should title the axis with the field name %j', (name) => {
    const {spec} = compile({
      data: {values: [{[name]: 1, b: 3}]},
      mark: {type: 'point', aria: false},
      encoding: {
        x: {field: escapeFieldName(name), type: 'quantitative'},
        y: {field: 'b', type: 'quantitative'},
      },
    });

    expect(spec.axes.filter((axis) => axis.title).map((axis) => axis.title)).toEqual([name, 'b']);
  });

  it.each(names)('should show the field named %j in tooltips and descriptions', async (name) => {
    const marks = await renderedMarks({
      data: {
        values: [
          {[name]: 1, b: 3},
          {[name]: 2, b: 4},
        ],
      },
      mark: {type: 'point', tooltip: true},
      encoding: {
        x: {field: escapeFieldName(name), type: 'quantitative'},
        y: {field: 'b', type: 'quantitative'},
      },
    });

    expect(marks.map((item) => item.tooltip)).toEqual([
      {[name]: '1', b: '3'},
      {[name]: '2', b: '4'},
    ]);
    expect(marks.map((item) => item.description)).toEqual([`${name}: 1; b: 3`, `${name}: 2; b: 4`]);
  });

  it.each(names)('should show the values of the nominal field named %j in tooltips and descriptions', async (name) => {
    const marks = await renderedMarks({
      data: {values: [{[name]: ['first', 'second']}]},
      mark: {type: 'point', tooltip: true},
      encoding: {color: {field: escapeFieldName(name), type: 'nominal'}},
    });

    expect(marks.map((item) => item.tooltip)).toEqual([{[name]: 'first\nsecond'}]);
    expect(marks.map((item) => item.description)).toEqual([`${name}: first second`]);
  });

  it.each(['say "hi"', 'a\\b', 'line1\nline2'])(
    'should show the title %j in tooltips and descriptions',
    async (title) => {
      const marks = await renderedMarks({
        data: {values: [{a: 1}]},
        mark: {type: 'point', tooltip: true},
        encoding: {x: {field: 'a', type: 'quantitative', title}},
      });

      expect(marks.map((item) => item.tooltip)).toEqual([{[title]: '1'}]);
      expect(marks.map((item) => item.description)).toEqual([`${title}: 1`]);
    },
  );

  it.each(['regression', 'loess'] as const)(
    'should read the default output of %s with the references of its input fields',
    async (transform) => {
      const x = 'x.a';
      const y = 'y[0]';
      const marks = await renderedMarks({
        data: {values: [1, 2, 3, 4].map((v) => ({[x]: v, [y]: 2 * v}))},
        transform: [{[transform]: escapeFieldName(y), on: escapeFieldName(x)} as any],
        mark: {type: 'point', aria: false},
        encoding: {
          x: {field: escapeFieldName(x), type: 'quantitative'},
          y: {field: escapeFieldName(y), type: 'quantitative'},
        },
      });

      expect(marks.length).toBeGreaterThan(1);
      for (const item of marks) {
        expect(item.datum[y]).toBeCloseTo(2 * item.datum[x]);
        expect(Number.isFinite(item.x) && Number.isFinite(item.y)).toBe(true);
      }
    },
  );

  it('should read the default output of flatten with the reference of its input field', async () => {
    const name = 'a.b';
    const marks = await renderedMarks({
      data: {
        values: [
          {[name]: [1, 2], b: 3},
          {[name]: [3], b: 4},
        ],
      },
      transform: [{flatten: [escapeFieldName(name)]}],
      mark: {type: 'point', aria: false},
      encoding: {
        x: {field: escapeFieldName(name), type: 'quantitative'},
        y: {field: 'b', type: 'quantitative'},
      },
    });

    expect(marks.map((item) => item.datum[name])).toEqual([1, 2, 3]);
    expect(marks.every((item) => Number.isFinite(item.x) && Number.isFinite(item.y))).toBe(true);
  });
});
