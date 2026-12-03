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
  const names = ['a.b', 'a[0]', "a'b", 'a"b', 'a\\b', 'a\\.b', 'a\\\\b'];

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
});
