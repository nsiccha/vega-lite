import type {AggregateOp, SignalRef, Transforms} from 'vega';
import {isArray, stringValue} from 'vega-util';
import {isBinning} from '../../bin.js';
import {COLUMN, FacetChannel, FACET_CHANNELS, POSITION_SCALE_CHANNELS, ROW} from '../../channel.js';
import {vgField} from '../../channeldef.js';
import * as log from '../../log/index.js';
import {hasDiscreteDomain} from '../../scale.js';
import {DEFAULT_SORT_OP, EncodingSortField, isSortField} from '../../sort.js';
import type {EncodingFacetMapping, FacetFieldDef} from '../../spec/facet.js';
import {flatAccessWithDatum, hash, unique} from '../../util.js';
import {isVgRangeStep, VgData} from '../../vega.schema.js';
import type {FacetModel} from '../facet.js';
import {HEADER_CHANNELS, HEADER_TYPES} from '../header/component.js';
import {Model} from '../model.js';
import {assembleDomain, getFieldFromDomain} from '../scale/domain.js';
import {sortArrayIndexField} from './calculate.js';
import {DataFlowNode} from './dataflow.js';

interface ChildIndependentFieldsWithStep {
  x?: string;
  y?: string;
}

export function isCrossedFacetWithCustomSort(facet: Pick<EncodingFacetMapping<string, SignalRef>, 'row' | 'column'>) {
  const {row, column} = facet;
  return !!(row && column && (isCustomSortField(row) || isCustomSortField(column)));
}

function isCustomSortField(fieldDef?: FacetFieldDef<string, SignalRef>) {
  return !!fieldDef && (isSortField(fieldDef.sort) || isArray(fieldDef.sort));
}

export function facetLookupKeyFieldName(model: Model, channel: FacetChannel) {
  return model.getName(`${channel}_facet_key`);
}

export function facetLookupKeyExpr(fieldDef: FacetFieldDef<string, SignalRef>, datum: 'datum' | 'datum.datum') {
  const fields = [vgField(fieldDef, {expr: datum})];

  if (isBinning(fieldDef.bin)) {
    fields.push(vgField(fieldDef, {expr: datum, binSuffix: 'end'}));
  }

  return `join([${fields
    .map((field) => `isValid(${field}) ? length(toString(${field})) + ':' + toString(${field}) : '-1:'`)
    .join(', ')}], '|')`;
}

/**
 * The name of the field that holds how many different values `field` has.
 */
function distinctFieldName(field: string) {
  return vgField({aggregate: 'distinct', field}, {forAs: true});
}

/**
 * Rows above the facet that a cell's scale is made from. Their data gets its name in assemble.
 */
export interface FacetCategorySource {
  data: () => string;
  field: string;
}

/**
 * The categories on a scale that each facet cell has for itself, when the rows of the facet do not tell how many there
 * are: a layer may filter or transform its rows first, and rows of other layers may lack the field.
 */
export interface FacetCategories {
  /** The dataset that holds the number of categories of each cell. */
  name: string;

  /** The field that names the count, as in `distinct_<field>`. */
  field: string;

  sources: FacetCategorySource[];
}

interface FacetChannelInfo {
  name: string;
  fields: string[];
  sortField?: EncodingSortField<string>;

  sortIndexField?: string;
}

/**
 * A node that helps us track what fields we are faceting by.
 */
export class FacetNode extends DataFlowNode {
  private readonly column: FacetChannelInfo;

  private readonly row: FacetChannelInfo;

  private readonly facet: FacetChannelInfo;

  public readonly childModel: Model;

  /**
   * Set in assemble, if the size of the cells cannot be told from the rows of this facet.
   */
  public categories: FacetCategories[] = [];

  /**
   * @param model The facet model.
   * @param name The name that this facet source will have.
   * @param data The source data for this facet data.
   */
  public constructor(
    parent: DataFlowNode,
    public readonly model: FacetModel,
    public readonly name: string,
    public data: string,
  ) {
    super(parent);

    for (const channel of FACET_CHANNELS) {
      const fieldDef = model.facet[channel];
      if (fieldDef) {
        const {bin, sort} = fieldDef;
        this[channel] = {
          name: model.getName(`${channel}_domain`),
          fields: [vgField(fieldDef), ...(isBinning(bin) ? [vgField(fieldDef, {binSuffix: 'end'})] : [])],
          ...(isSortField(sort)
            ? {sortField: sort as EncodingSortField<string>}
            : isArray(sort)
              ? {sortIndexField: sortArrayIndexField(fieldDef, channel)}
              : {}),
        };
      }
    }
    this.childModel = model.child;
  }

  public hash() {
    let out = `Facet`;

    for (const channel of FACET_CHANNELS) {
      if (this[channel]) {
        out += ` ${channel.charAt(0)}:${hash(this[channel])}`;
      }
    }

    return out;
  }

  get fields() {
    const f: string[] = [];

    for (const channel of FACET_CHANNELS) {
      if (this[channel]?.fields) {
        f.push(...this[channel].fields);
      }
    }
    return f;
  }

  /**
   * The sort index fields of the facet channels that are sorted by an array.
   */
  public get sortIndexFields(): string[] {
    const fields: string[] = [];

    for (const channel of FACET_CHANNELS) {
      const sortIndexField = this[channel]?.sortIndexField;
      if (sortIndexField) {
        fields.push(sortIndexField);
      }
    }
    return fields;
  }

  public get canMoveBelowAggregate(): boolean {
    for (const channel of FACET_CHANNELS) {
      const info = this[channel];
      if (!info) {
        continue;
      }
      if (info.sortField || (info.sortIndexField && isBinning(this.model.facet[channel].bin))) {
        return false;
      }
    }
    return true;
  }

  public dependentFields() {
    const depFields = new Set<string>(this.fields);

    for (const channel of FACET_CHANNELS) {
      if (this[channel]) {
        if (this[channel].sortField) {
          depFields.add(this[channel].sortField.field);
        }
        if (this[channel].sortIndexField) {
          depFields.add(this[channel].sortIndexField);
        }
      }
    }

    return depFields;
  }

  public producedFields() {
    return new Set<string>(); // facet does not produce any new fields
  }

  /**
   * The name to reference this source is its name.
   */
  public getSource() {
    return this.name;
  }

  private getChildIndependentFieldsWithStep() {
    const childIndependentFieldsWithStep: ChildIndependentFieldsWithStep = {};

    for (const channel of POSITION_SCALE_CHANNELS) {
      const childScaleComponent = this.childModel.component.scales[channel];
      if (childScaleComponent && !childScaleComponent.merged) {
        const type = childScaleComponent.get('type');
        const range = childScaleComponent.get('range');

        if (hasDiscreteDomain(type) && isVgRangeStep(range)) {
          const domain = assembleDomain(this.childModel, channel);
          const field = getFieldFromDomain(domain);
          if (field) {
            childIndependentFieldsWithStep[channel] = field;
          } else {
            log.warn(log.message.unknownField(channel));
          }
        }
      }
    }

    return childIndependentFieldsWithStep;
  }

  private assembleRowColumnHeaderData(
    channel: 'row' | 'column' | 'facet',
    crossedDataName: string,
    childIndependentFieldsWithStep: ChildIndependentFieldsWithStep,
  ): VgData {
    const childChannel = ({row: 'y', column: 'x', facet: undefined} as const)[channel];

    const fields: string[] = [];
    const ops: AggregateOp[] = [];
    const as: string[] = [];

    if (childChannel && childIndependentFieldsWithStep && childIndependentFieldsWithStep[childChannel]) {
      if (crossedDataName) {
        // If there is a crossed data, calculate max
        fields.push(`distinct_${childIndependentFieldsWithStep[childChannel]}`);

        ops.push('max');
      } else {
        // If there is no crossed data, just calculate distinct
        fields.push(childIndependentFieldsWithStep[childChannel]);
        ops.push('distinct');
      }
      // Although it is technically a max, just name it distinct so it's easier to refer to it
      as.push(distinctFieldName(childIndependentFieldsWithStep[childChannel]));
    }

    const {sortField, sortIndexField} = this[channel];
    if (sortField) {
      const {op = DEFAULT_SORT_OP, field} = sortField;
      fields.push(field);
      ops.push(op);
      as.push(vgField(sortField, {forAs: true}));
    } else if (sortIndexField) {
      fields.push(sortIndexField);
      ops.push('max');
      as.push(sortIndexField);
    }

    return {
      name: this[channel].name,
      // Use data from the crossed one if it exist
      source: crossedDataName ?? this.data,
      transform: [
        {
          type: 'aggregate',
          groupby: this[channel].fields,
          ...(fields.length
            ? {
                fields,
                ops,
                as,
              }
            : {}),
        },
        // The crossed data already has the right counts.
        ...(crossedDataName ? [] : this.assembleCategoryCounts(this[channel].fields, as)),
      ],
    };
  }

  /**
   * Transforms that replace the counts `as` of aggregated facet rows by the number of categories on the scale of each
   * cell. A cell that has rows but no category keeps the size of one.
   */
  private assembleCategoryCounts(groupby: string[], as: string[]): Transforms[] {
    const categories = this.categories.filter(({field}) => as.includes(distinctFieldName(field)));
    if (categories.length === 0) {
      return [];
    }

    const {key, transform} = this.assembleCellKey(groupby);
    return [
      ...transform,
      ...categories.flatMap(({name, field}): Transforms[] => {
        const count = distinctFieldName(field);
        return [
          {type: 'lookup', from: name, key, fields: [key], values: ['categories'], as: [name], default: 0},
          {
            type: 'formula',
            expr: `max(datum[${stringValue(count)}] ? 1 : 0, datum[${stringValue(name)}])`,
            as: count,
          },
        ];
      }),
    ];
  }

  /**
   * A single field that tells the cells apart as Vega's `groupby` does.
   */
  private assembleCellKey(groupby: string[]): {key: string; transform: Transforms[]} {
    if (groupby.length === 1) {
      return {key: groupby[0], transform: []};
    }
    const key = this.model.getName('cell_key');
    const expr = groupby.map((field) => flatAccessWithDatum(field)).join(` + '|' + `);
    return {key, transform: [{type: 'formula', expr, as: key}]};
  }

  /**
   * Data with the number of categories of each cell, and the data that the cells are drawn from.
   * They come after the data that `categories` refers to.
   */
  public assembleCategories(): VgData[] {
    const data: VgData[] = [];
    const {fields: groupby} = this;
    const {transform} = this.assembleCellKey(groupby);

    for (const {name, sources} of this.categories) {
      const single = sources.length === 1;
      if (!single) {
        // Different fields, or rows that are in several sources, must count once.
        sources.forEach(({data: source, field}, i) => {
          data.push({
            name: `${name}_${i}`,
            source: source(),
            transform: [
              {type: 'aggregate', groupby: unique([...groupby, field], hash)},
              {type: 'formula', expr: flatAccessWithDatum(field), as: 'category'},
            ],
          });
        });
      }
      data.push({
        name,
        source: single ? sources[0].data() : sources.map((_, i) => `${name}_${i}`),
        transform: [
          {
            type: 'aggregate',
            groupby,
            fields: [single ? sources[0].field : 'category'],
            ops: ['distinct'],
            as: ['categories'],
          },
          ...transform,
        ],
      });
    }

    const {aggregate} = this.model.assembleFacet();
    data.push({
      name: this.model.getName('cell_domain'),
      source: this.data,
      transform: [{type: 'aggregate', groupby, ...aggregate}, ...this.assembleCategoryCounts(groupby, aggregate.as)],
    });
    return data;
  }

  private assembleFacetHeaderData(childIndependentFieldsWithStep: ChildIndependentFieldsWithStep) {
    const {columns} = this.model.layout;
    const {layoutHeaders} = this.model.component;
    const data: VgData[] = [];

    const hasSharedAxis: {row?: true; column?: true} = {};
    for (const headerChannel of HEADER_CHANNELS) {
      for (const headerType of HEADER_TYPES) {
        const headers = layoutHeaders[headerChannel]?.[headerType] ?? [];
        for (const header of headers) {
          if (header.axes?.length > 0) {
            hasSharedAxis[headerChannel] = true;
            break;
          }
        }
      }

      if (hasSharedAxis[headerChannel]) {
        const cardinality = `length(data("${this.facet.name}"))`;

        const stop =
          headerChannel === 'row'
            ? columns
              ? {signal: `ceil(${cardinality} / ${columns})`}
              : 1
            : columns
              ? {signal: `min(${cardinality}, ${columns})`}
              : {signal: cardinality};

        data.push({
          name: `${this.facet.name}_${headerChannel}`,
          transform: [
            {
              type: 'sequence',
              start: 0,
              stop,
            },
          ],
        });
      }
    }

    const {row, column} = hasSharedAxis;

    if (row || column) {
      data.unshift(this.assembleRowColumnHeaderData('facet', null, childIndependentFieldsWithStep));
    }

    return data;
  }

  private assembleFacetLookupDomainData(channel: 'row' | 'column'): VgData | null {
    const facetChannel = this[channel];

    if (!facetChannel || (!facetChannel.sortField && !facetChannel.sortIndexField)) {
      return null;
    }

    return {
      name: this.model.getName(`${channel}_lookup_domain`),
      source: facetChannel.name,
      transform: [
        {
          type: 'formula',
          expr: facetLookupKeyExpr(this.model.facet[channel], 'datum'),
          as: facetLookupKeyFieldName(this.model, channel),
        },
      ],
    };
  }

  private assembleFacetSortLookupData(): VgData[] {
    return ([ROW, COLUMN] as const)
      .map((channel) => this.assembleFacetLookupDomainData(channel))
      .filter((lookupData): lookupData is VgData => lookupData !== null);
  }

  public assemble() {
    const data: VgData[] = [];
    let crossedDataName = null;
    const childIndependentFieldsWithStep = this.getChildIndependentFieldsWithStep();

    const {column, row, facet} = this;

    if (column && row && (childIndependentFieldsWithStep.x || childIndependentFieldsWithStep.y)) {
      // Need to create a cross dataset to correctly calculate cardinality
      crossedDataName = `cross_${this.column.name}_${this.row.name}`;

      const fields: string[] = [].concat(
        childIndependentFieldsWithStep.x ?? [],
        childIndependentFieldsWithStep.y ?? [],
      );
      const ops = fields.map((): AggregateOp => 'distinct');

      data.push({
        name: crossedDataName,
        source: this.data,
        transform: [
          {
            type: 'aggregate',
            groupby: this.fields,
            fields,
            ops,
          },
          ...this.assembleCategoryCounts(this.fields, fields.map(distinctFieldName)),
        ],
      });
    }

    for (const channel of [COLUMN, ROW]) {
      if (this[channel]) {
        data.push(this.assembleRowColumnHeaderData(channel, crossedDataName, childIndependentFieldsWithStep));
      }
    }

    if (isCrossedFacetWithCustomSort(this.model.facet)) {
      data.push(...this.assembleFacetSortLookupData());
    }

    if (facet) {
      const facetData = this.assembleFacetHeaderData(childIndependentFieldsWithStep);
      if (facetData) {
        data.push(...facetData);
      }
    }

    return data;
  }
}
