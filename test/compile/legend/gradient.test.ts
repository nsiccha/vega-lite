import {parse, View} from 'vega';
import {compile} from '../../../src/compile/compile.js';
import {TopLevelSpec} from '../../../src/spec/index.js';

describe('continuous paint legends', () => {
  async function render(spec: TopLevelSpec) {
    const compiled = compile(spec).spec;
    const view = await new View(parse(compiled), {renderer: 'none'}).runAsync();
    try {
      return {compiled, svg: await view.toSVG()};
    } finally {
      view.finalize();
    }
  }

  const data = {values: [{v: 1}, {v: 3}]};
  const continuous = {field: 'v', type: 'quantitative'} as const;

  it.each(['color', 'fill'] as const)('renders one gradient for matching %s and stroke', async (channel) => {
    const {compiled, svg} = await render({
      data,
      mark: 'rect',
      encoding: {[channel]: continuous, stroke: continuous},
    });
    expect(compiled.legends).toHaveLength(1);
    expect(svg).toContain('role-legend-gradient');
    expect(svg).not.toContain('role-legend-symbol');
  });

  it('preserves an explicitly requested gradient through merging', async () => {
    const {compiled, svg} = await render({
      data,
      mark: 'rect',
      encoding: {color: {...continuous, legend: {type: 'gradient'}}, stroke: continuous},
    });
    expect(compiled.legends).toHaveLength(1);
    expect(svg).toContain('role-legend-gradient');
    expect(svg).not.toContain('role-legend-symbol');
  });

  it.each(['color', 'stroke'] as const)('disabling %s does not hide another channel legend', async (channel) => {
    const {compiled, svg} = await render({
      data,
      mark: 'rect',
      encoding: {color: continuous, stroke: continuous, [channel]: {...continuous, legend: null}},
    });
    expect(compiled.legends).toHaveLength(1);
    expect(svg).toContain('role-legend-gradient');
    expect(svg).not.toContain('role-legend-symbol');
  });

  it('renders a gradient shared by filled and stroked layers', async () => {
    const {compiled, svg} = await render({
      data,
      encoding: {x: continuous, y: continuous, color: continuous},
      layer: [{mark: 'line'}, {mark: 'circle'}],
    });
    expect(compiled.legends).toHaveLength(1);
    expect(svg).toContain('role-legend-gradient');
    expect(svg).not.toContain('role-legend-symbol');
  });

  it('keeps an explicitly requested symbol legend', async () => {
    const {svg} = await render({
      data,
      mark: 'rect',
      encoding: {color: {...continuous, legend: {type: 'symbol'}}, stroke: continuous},
    });
    expect(svg).toContain('role-legend-symbol');
    expect(svg).not.toContain('role-legend-gradient');
  });

  it('keeps symbols when the shared legend also encodes size', async () => {
    const {svg} = await render({
      data,
      mark: 'circle',
      encoding: {color: continuous, stroke: continuous, size: continuous},
    });
    expect(svg).toContain('role-legend-symbol');
    expect(svg).not.toContain('role-legend-gradient');
  });

  it('keeps categorical fill and stroke legends as symbols', async () => {
    const categorical = {...continuous, type: 'nominal'} as const;
    const {compiled, svg} = await render({
      data,
      mark: 'rect',
      encoding: {color: categorical, stroke: categorical},
    });
    expect(compiled.legends).toHaveLength(1);
    expect(svg).toContain('role-legend-symbol');
    expect(svg).not.toContain('role-legend-gradient');
  });

  it('shares a gradient for different fields with identical explicit continuous paint scales', async () => {
    const scale = {domain: [0, 5], scheme: 'viridis' as const};
    const {compiled, svg} = await render({
      data: {
        values: [
          {v: 1, w: 2},
          {v: 3, w: 4},
        ],
      },
      mark: 'rect',
      encoding: {
        color: {...continuous, title: 'Value', scale},
        stroke: {...continuous, field: 'w', title: 'Other', scale},
      },
    });
    expect(compiled.legends).toHaveLength(1);
    expect(compiled.legends[0].title).toBe('Value, Other');
    expect(svg).toContain('role-legend-gradient');
    expect(svg).not.toContain('role-legend-symbol');
  });

  it.each(['scheme', 'domain', 'reverse'] as const)('keeps different explicit paint %ss separate', async (property) => {
    const scale = {domain: [0, 5], scheme: 'viridis' as const, reverse: false};
    const different = {scheme: 'magma' as const, domain: [0, 10], reverse: true};
    const {compiled} = await render({
      data,
      mark: 'rect',
      encoding: {
        color: {...continuous, scale},
        stroke: {...continuous, scale: {...scale, [property]: different[property]}},
      },
    });
    expect(compiled.legends).toHaveLength(2);
  });

  it('keeps conflicting authored orientations separate', async () => {
    const {compiled} = await render({
      data,
      mark: 'rect',
      encoding: {
        color: {...continuous, legend: {orient: 'left'}},
        stroke: {...continuous, legend: {orient: 'right'}},
      },
    });
    expect(compiled.legends).toHaveLength(2);
    expect(compiled.legends.map((legend) => legend.orient)).toEqual(['left', 'right']);
  });

  it('keeps both guides disabled when both channels request it', async () => {
    const disabled = {...continuous, legend: null as null};
    const {compiled} = await render({data, mark: 'rect', encoding: {color: disabled, stroke: disabled}});
    expect(compiled.legends).toBeUndefined();
  });

  it('keeps the existing shared-layer disable semantics', async () => {
    const {compiled} = await render({
      data,
      layer: [
        {mark: 'line', encoding: {color: continuous}},
        {mark: 'circle', encoding: {color: {...continuous, legend: null}}},
      ],
    });
    expect(compiled.legends).toBeUndefined();
  });

  it.each(['linear', 'quantize'] as const)('preserves an authored symbol type on a %s scale', async (type) => {
    const {svg} = await render({
      data,
      mark: 'rect',
      encoding: {color: {...continuous, scale: {type}, legend: {type: 'symbol'}}},
    });
    expect(svg).toContain('role-legend-symbol');
    expect(svg).not.toContain('role-legend-gradient');
  });
});
