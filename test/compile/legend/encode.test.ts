import {COLOR, OPACITY, SHAPE, SIZE, STROKEDASH, STROKEWIDTH} from '../../../src/channel.js';
import {compile} from '../../../src/compile/compile.js';
import {LegendComponent} from '../../../src/compile/legend/component.js';
import * as encode from '../../../src/compile/legend/encode.js';
import {getLegendType} from '../../../src/compile/legend/properties.js';
import {Encoding} from '../../../src/encoding.js';
import {parseUnitModelWithScale} from '../../util.js';

describe('compile/legend', () => {
  const symbolLegend = new LegendComponent({type: 'symbol'});
  const gradientLegend = new LegendComponent({type: 'gradient'});

  describe('encode.symbols', () => {
    it('should not have fill, strokeDash, or strokeDashOffset', () => {
      const legendType = getLegendType({legend: {}, channel: COLOR, scaleType: 'ordinal'});
      const symbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'a', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: 'point',
            encoding: {
              x: {field: 'a', type: 'nominal'},
              color: {field: 'a', type: 'nominal'},
            },
          }),
          channel: COLOR,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect(symbol.fill).toEqual({value: 'transparent'});
      expect((symbol ?? {}).strokeDash).toBeUndefined();
      expect((symbol ?? {}).strokeDashOffset).toBeUndefined();
    });

    it('should have fill if a color encoding exists', () => {
      const legendType = getLegendType({legend: {}, channel: COLOR, scaleType: 'ordinal'});
      const symbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'a', type: 'quantitative'},
          model: parseUnitModelWithScale({
            mark: {
              type: 'circle',
              opacity: 0.3,
            },
            encoding: {
              x: {field: 'a', type: 'nominal'},
              color: {field: 'a', type: 'nominal'},
              size: {field: 'a', type: 'quantitative'},
            },
          }),
          channel: SIZE,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect(symbol.fill).toEqual({value: 'black'});
      expect(symbol.fillOpacity).toEqual({value: 0.3});
    });

    it('should have default opacity', () => {
      const legendType = getLegendType({legend: {}, channel: COLOR, scaleType: 'ordinal'});
      const symbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'a', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: 'point',
            encoding: {
              color: {field: 'a', type: 'nominal'},
            },
          }),
          channel: COLOR,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect((symbol.opacity as any).value).toBe(0.7); // default opacity is 0.7.
    });

    it('should use symbolOpacity when set', () => {
      const symbolLegendWithProps = new LegendComponent({type: 'symbol', symbolOpacity: 0.9});
      const legendType = getLegendType({legend: {}, channel: COLOR, scaleType: 'ordinal'});
      const symbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'a', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: 'point',
            encoding: {
              color: {field: 'a', type: 'nominal'},
            },
          }),
          channel: COLOR,
          legendCmpt: symbolLegendWithProps,
          legendType,
        },
      );
      expect(symbol.opacity).toBeUndefined();
    });

    it('should return the maximum value when there is a condition', () => {
      const legendType = getLegendType({legend: {}, channel: COLOR, scaleType: 'ordinal'});
      const symbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'a', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: 'point',
            encoding: {
              color: {field: 'a', type: 'nominal'},
              opacity: {
                condition: {param: 'brush', value: 1},
                value: 0,
              },
            },
          }),
          channel: COLOR,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect((symbol.opacity as any).value).toBe(1);
    });

    it('should use legend base fill instead of config.scale.invalid on unrelated legends for filled marks', () => {
      const legendType = getLegendType({legend: {}, channel: SHAPE, scaleType: 'ordinal'});
      const symbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: true},
            encoding: {
              x: {field: 'x', type: 'quantitative'},
              y: {field: 'y', type: 'quantitative'},
              color: {field: 'z', type: 'quantitative', scale: {domain: [0, 5]}},
              shape: {field: 'day', type: 'nominal'},
            },
            config: {
              scale: {invalid: {color: {value: 'transparent'}}},
              legend: {symbolBaseFillColor: 'rgb(200,210,220)'},
            },
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect(symbol.fill).toEqual({value: 'rgb(200,210,220)'});
      expect(symbol.fillOpacity).toEqual({value: 0.7});
    });

    it('should match plain field encoding for shape, size, strokeDash and explicit fill/stroke channels under invalid and clip conditions', () => {
      const plain = compile({
        data: {
          values: [
            {x: 1, y: 1, z: 1, day: 'Mon'},
            {x: 2, y: 2, z: 4, day: 'Tue'},
          ],
        },
        mark: {type: 'point', filled: true},
        encoding: {
          x: {field: 'x', type: 'quantitative'},
          y: {field: 'y', type: 'quantitative'},
          color: {field: 'z', type: 'quantitative', scale: {domain: [0, 5]}},
          shape: {field: 'day', type: 'nominal'},
          size: {field: 'y', type: 'quantitative'},
        },
        config: {legend: {symbolBaseFillColor: 'rgb(200,210,220)'}},
      }).spec;
      const conditional = compile({
        data: {
          values: [
            {x: 1, y: 1, z: 1, day: 'Mon'},
            {x: 2, y: 2, z: 4, day: 'Tue'},
          ],
        },
        mark: {type: 'point', filled: true},
        encoding: {
          x: {field: 'x', type: 'quantitative'},
          y: {field: 'y', type: 'quantitative'},
          color: {
            field: 'z',
            type: 'quantitative',
            scale: {domain: [0, 5]},
            condition: [
              {test: 'isValid(datum["z"]) && datum["z"] < 0', value: 'red'},
              {test: 'isValid(datum["z"]) && datum["z"] > 5', value: 'green'},
            ],
          },
          shape: {field: 'day', type: 'nominal'},
          size: {field: 'y', type: 'quantitative'},
        },
        config: {
          scale: {invalid: {color: {value: 'transparent'}}},
          legend: {symbolBaseFillColor: 'rgb(200,210,220)'},
        },
      }).spec;

      const shapeLegendPlain = plain.legends.find((l) => l.shape);
      const shapeLegendCond = conditional.legends.find((l) => l.shape);
      const sizeLegendPlain = plain.legends.find((l) => l.size);
      const sizeLegendCond = conditional.legends.find((l) => l.size);
      expect(shapeLegendCond.encode.symbols.update).toEqual(shapeLegendPlain.encode.symbols.update);
      expect(sizeLegendCond.encode.symbols.update).toEqual(sizeLegendPlain.encode.symbols.update);

      // The colour gradient legend and the data mark's own conditional fill remain intact.
      const colorLegend = conditional.legends.find((l) => l.fill === 'color');
      expect(colorLegend).toBeDefined();
      const markFill = (conditional.marks[0].encode.update as any).fill;
      expect(Array.isArray(markFill)).toBe(true);
      expect(markFill.some((e: any) => e.value === 'transparent')).toBe(true);
      expect(markFill.some((e: any) => e.value === 'red')).toBe(true);
      expect(markFill.some((e: any) => e.value === 'green')).toBe(true);
    });

    it('should use legend base fill instead of conditional clip color on unrelated legends and respect symbolFillColor', () => {
      const legendType = getLegendType({legend: {}, channel: SHAPE, scaleType: 'ordinal'});
      const baseSpec = {
        mark: {type: 'point' as const, filled: true, stroke: 'navy'},
        encoding: {
          x: {field: 'x', type: 'quantitative' as const},
          y: {field: 'y', type: 'quantitative' as const},
          color: {
            field: 'z',
            type: 'quantitative' as const,
            scale: {domain: [0, 5]},
            condition: [
              {test: 'isValid(datum["z"]) && datum["z"] < 0', value: 'red'},
              {test: 'isValid(datum["z"]) && datum["z"] > 5', value: 'green'},
            ],
          },
          shape: {field: 'day', type: 'nominal' as const},
        },
      };

      const defaultSymbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale(baseSpec),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect(defaultSymbol.fill).toEqual({value: 'black'});
      expect(defaultSymbol.stroke).toEqual({value: 'navy'});

      const explicitSymbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            ...baseSpec,
            config: {scale: {invalid: {color: {value: 'transparent'}}}},
          }),
          channel: SHAPE,
          legendCmpt: new LegendComponent({type: 'symbol', symbolFillColor: 'orange'}),
          legendType,
        },
      );
      expect(explicitSymbol.fill).toBeUndefined();
      expect(explicitSymbol.stroke).toEqual({value: 'navy'});

      const themedBaseSymbol = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            ...baseSpec,
            config: {
              scale: {invalid: {color: {value: 'transparent'}}},
              legend: {symbolBaseFillColor: '#334455'},
            },
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType,
        },
      );
      expect(themedBaseSymbol.fill).toEqual({value: '#334455'});
    });

    it('should omit stroke field and keep transparent fill on unrelated legends for unfilled and line marks with invalid or conditional color', () => {
      const shapeType = getLegendType({legend: {}, channel: SHAPE, scaleType: 'ordinal'});
      const unfilled = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: false},
            encoding: {
              color: {
                field: 'z',
                type: 'quantitative',
                condition: [{test: 'isValid(datum["z"]) && datum["z"] < 0', value: 'red'}],
              },
              shape: {field: 'day', type: 'nominal'},
            },
            config: {scale: {invalid: {color: {value: 'transparent'}}}},
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType: shapeType,
        },
      );
      expect(unfilled.fill).toEqual({value: 'transparent'});
      expect(unfilled.stroke).toBeUndefined();

      const dashType = getLegendType({legend: {}, channel: STROKEDASH, scaleType: 'ordinal'});
      const lineDash = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: 'line',
            encoding: {
              color: {
                field: 'z',
                type: 'quantitative',
                condition: [{test: 'isValid(datum["z"]) && datum["z"] < 0', value: 'red'}],
              },
              strokeDash: {field: 'day', type: 'nominal'},
            },
            config: {scale: {invalid: {color: {value: 'transparent'}}}},
          }),
          channel: STROKEDASH,
          legendCmpt: symbolLegend,
          legendType: dashType,
        },
      );
      expect(lineDash?.stroke).toBeUndefined();

      const widthType = getLegendType({legend: {}, channel: STROKEWIDTH, scaleType: 'linear'});
      const lineWidth = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'w', type: 'quantitative'},
          model: parseUnitModelWithScale({
            mark: 'line',
            encoding: {
              color: {
                field: 'z',
                type: 'quantitative',
                condition: [{test: 'isValid(datum["z"]) && datum["z"] < 0', value: 'red'}],
              },
              strokeWidth: {field: 'w', type: 'quantitative'},
            },
            config: {scale: {invalid: {color: {value: 'transparent'}}}},
          }),
          channel: STROKEWIDTH,
          legendCmpt: symbolLegend,
          legendType: widthType,
        },
      );
      expect(lineWidth?.stroke).toBeUndefined();
    });

    it('should preserve fallback value for conditional field color with explicit value and handle opacity legends beside conditional color', () => {
      const shapeType = getLegendType({legend: {}, channel: SHAPE, scaleType: 'ordinal'});
      const brushed = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: true},
            params: [{name: 'brush', select: 'interval'}],
            encoding: {
              color: {
                condition: {param: 'brush', field: 'z', type: 'quantitative'},
                value: 'grey',
              },
              shape: {field: 'day', type: 'nominal'},
            },
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType: shapeType,
        },
      );
      expect(brushed.fill).toEqual({value: 'grey'});

      const opacityType = getLegendType({legend: {}, channel: OPACITY, scaleType: 'linear'});
      const opacityLegend = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'w', type: 'quantitative'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: true},
            encoding: {
              color: {field: 'z', type: 'quantitative'},
              opacity: {field: 'w', type: 'quantitative'},
            },
            config: {scale: {invalid: {color: {value: 'transparent'}}}},
          }),
          channel: OPACITY,
          legendCmpt: symbolLegend,
          legendType: opacityType,
        },
      );
      expect(opacityLegend.fill).toEqual({value: 'black'});
      expect(opacityLegend.fillOpacity).toEqual({value: 0.7});
      expect(opacityLegend.opacity).toBeUndefined();
    });

    it('should preserve fixed mark color and pure conditional value color on unrelated legends', () => {
      const shapeType = getLegendType({legend: {}, channel: SHAPE, scaleType: 'ordinal'});
      const fixed = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: true, color: 'purple'},
            encoding: {shape: {field: 'day', type: 'nominal'}},
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType: shapeType,
        },
      );
      expect(fixed.fill).toEqual({value: 'purple'});

      const pureConditionalValue = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: true},
            encoding: {
              color: {condition: {test: 'datum.x > 0', value: 'red'}, value: 'blue'},
              shape: {field: 'day', type: 'nominal'},
            },
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType: shapeType,
        },
      );
      expect(pureConditionalValue.fill).toEqual({value: 'blue'});

      const explicitFillAndStroke = encode.symbols(
        {},
        {
          fieldOrDatumDef: {field: 'day', type: 'nominal'},
          model: parseUnitModelWithScale({
            mark: {type: 'point', filled: true},
            encoding: {
              fill: {
                field: 'z',
                type: 'quantitative',
                condition: [{test: 'datum.z < 0', value: 'red'}],
              },
              stroke: {
                field: 'z',
                type: 'quantitative',
                condition: [{test: 'datum.z < 0', value: 'red'}],
              },
              shape: {field: 'day', type: 'nominal'},
            },
            config: {scale: {invalid: {fill: {value: 'transparent'}, stroke: {value: 'transparent'}}}},
          }),
          channel: SHAPE,
          legendCmpt: symbolLegend,
          legendType: shapeType,
        },
      );
      expect(explicitFillAndStroke.fill).toEqual({value: 'black'});
      expect(explicitFillAndStroke.stroke).toBeUndefined();
    });
  });

  describe('encode.gradient', () => {
    it('should have default opacity', () => {
      const gradient = encode.gradient(
        {},
        {
          fieldOrDatumDef: {field: 'a', type: 'quantitative'},
          model: parseUnitModelWithScale({
            mark: 'point',
            encoding: {
              color: {field: 'a', type: 'nominal'},
            },
          }),
          channel: COLOR,
          legendCmpt: gradientLegend,
          legendType: 'gradient',
        },
      );

      expect((gradient.opacity as any).value).toBe(0.7); // default opacity is 0.7.
    });
  });

  describe('encode.labels', () => {
    it('returns correct expression for custom format Type', () => {
      const fieldDef: Encoding<string>['color'] = {
        field: 'a',
        type: 'temporal',
        legend: {format: 'abc', formatType: 'customDateFormat'},
      };
      const model = parseUnitModelWithScale({
        mark: 'point',
        encoding: {color: fieldDef},
        config: {customFormatTypes: true},
      });
      const label = encode.labels(
        {},
        {fieldOrDatumDef: fieldDef, model, channel: COLOR, legendCmpt: symbolLegend, legendType: 'symbol'},
      );
      expect(label.text).toEqual({signal: 'customDateFormat(datum.value, "abc")'});
    });
  });

  it('returns correct expression for custom format Type from config.numberFormatType', () => {
    const fieldDef: Encoding<string>['color'] = {
      field: 'a',
      type: 'quantitative',
    };

    const model = parseUnitModelWithScale({
      mark: 'point',
      encoding: {color: fieldDef},
      config: {customFormatTypes: true, numberFormat: 'abc', numberFormatType: 'customDateFormat'},
    });

    const label = encode.labels(
      {},
      {fieldOrDatumDef: fieldDef, model, channel: COLOR, legendCmpt: symbolLegend, legendType: 'symbol'},
    );
    expect(label.text).toEqual({signal: 'customDateFormat(datum.value, "abc")'});
  });

  it('returns correct expression for custom format Type from config.timeFormatType', () => {
    const fieldDef: Encoding<string>['color'] = {
      field: 'a',
      type: 'temporal',
    };

    const model = parseUnitModelWithScale({
      mark: 'point',
      encoding: {color: fieldDef},
      config: {customFormatTypes: true, timeFormat: 'abc', timeFormatType: 'customDateFormat'},
    });

    const label = encode.labels(
      {},
      {fieldOrDatumDef: fieldDef, model, channel: COLOR, legendCmpt: symbolLegend, legendType: 'symbol'},
    );
    expect(label.text).toEqual({signal: 'customDateFormat(datum.value, "abc")'});
  });

  it('prefers timeUnit over config.timeFormatType', () => {
    const fieldDef: Encoding<string>['color'] = {
      field: 'a',
      type: 'temporal',
      timeUnit: 'date',
    };

    const model = parseUnitModelWithScale({
      mark: 'point',
      encoding: {color: fieldDef},
      config: {customFormatTypes: true, timeFormat: 'abc', timeFormatType: 'customDateFormat'},
    });

    const label = encode.labels(
      {},
      {fieldOrDatumDef: fieldDef, model, channel: COLOR, legendCmpt: symbolLegend, legendType: 'symbol'},
    );
    expect(label).toBeUndefined();
  });
});
