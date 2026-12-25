import {isString} from 'vega-util';
import {POSITION_SCALE_CHANNELS} from '../../channel.js';
import {DataSourceType} from '../../data.js';
import * as log from '../../log/index.js';
import {hasDiscreteDomain} from '../../scale.js';
import {
  isDataRefDomain,
  isDataRefUnionedDomain,
  isFieldRefUnionDomain,
  isVgRangeStep,
  VgDomain,
} from '../../vega.schema.js';
import {assembleDomain, getFieldFromDomain} from '../scale/domain.js';
import {AggregateNode} from './aggregate.js';
import {BinNode} from './bin.js';
import {CalculateNode} from './calculate.js';
import {DataFlowNode, OutputNode} from './dataflow.js';
import {FacetCategories, FacetCategorySource, FacetNode} from './facet.js';
import {FilterNode} from './filter.js';
import {FilterInvalidNode} from './filterinvalid.js';
import {FlattenTransformNode} from './flatten.js';
import {FoldTransformNode} from './fold.js';
import {ParseNode} from './formatparse.js';
import {IdentifierNode} from './identifier.js';
import {JoinAggregateTransformNode} from './joinaggregate.js';
import {LookupNode} from './lookup.js';
import {FACET_SCALE_PREFIX} from './optimize.js';
import {StackNode} from './stack.js';
import {TimeUnitNode} from './timeunit.js';
import {WindowTransformNode} from './window.js';

/**
 * Clones the subtree and ignores output nodes except for the leaves, which are renamed.
 */
function cloneSubtree(facet: FacetNode) {
  function clone(node: DataFlowNode): DataFlowNode[] {
    if (!(node instanceof FacetNode)) {
      const copy = node.clone();

      if (copy instanceof OutputNode) {
        const newName = FACET_SCALE_PREFIX + copy.getSource();
        copy.setSource(newName);

        facet.model.component.data.outputNodes[newName] = copy;
      } else if (
        copy instanceof AggregateNode ||
        copy instanceof StackNode ||
        copy instanceof WindowTransformNode ||
        copy instanceof JoinAggregateTransformNode
      ) {
        copy.addDimensions(facet.fields);
      }
      for (const n of node.children.flatMap(clone)) {
        n.parent = copy;
      }

      return [copy];
    }

    return node.children.flatMap(clone);
  }
  return clone;
}

/**
 * Checks whether facet node can swap with the given child to move further down the dataflow.
 */
function canMoveFacetBelow(facet: FacetNode, child: DataFlowNode): boolean {
  if (child instanceof OutputNode) {
    return false;
  }
  if (child instanceof AggregateNode) {
    return facet.canMoveBelowAggregate;
  }
  return true;
}

/**
 * Move facet nodes down to the next fork or output node. Also pull the main output with the facet node.
 * After moving down the facet node, make a copy of the subtree and make it a child of the main output.
 */
export function moveFacetDown(node: DataFlowNode) {
  if (node instanceof FacetNode) {
    if (node.numChildren() === 1 && canMoveFacetBelow(node, node.children[0])) {
      // move down until we hit a fork, an output node, or an aggregate that would break sorting
      const child = node.children[0];

      if (
        child instanceof AggregateNode ||
        child instanceof StackNode ||
        child instanceof WindowTransformNode ||
        child instanceof JoinAggregateTransformNode
      ) {
        child.addDimensions(node.fields);

        if (child instanceof AggregateNode) {
          // also group by the sort index fields so that the aggregate does not drop them
          child.addDimensions(node.sortIndexFields);
        }
      }

      child.swapWithParent();
      moveFacetDown(node);
    } else {
      // move main to facet

      const facetMain = node.model.component.data.main;
      moveMainDownToFacet(facetMain);

      // replicate the subtree and place it before the facet's main node
      const cloner = cloneSubtree(node);
      const copy: DataFlowNode[] = node.children.map(cloner).flat();
      for (const c of copy) {
        c.parent = facetMain;
      }
    }
  } else {
    node.children.map(moveFacetDown);
  }
}

function moveMainDownToFacet(node: DataFlowNode) {
  if (node instanceof OutputNode && node.type === DataSourceType.Main) {
    if (node.numChildren() === 1) {
      const child = node.children[0];
      if (!(child instanceof FacetNode)) {
        child.swapWithParent();
        moveMainDownToFacet(node);
      }
    }
  }
}

/**
 * Transforms whose copy above the facet has the same rows as the transform in all cells together, and keeps the fields
 * that tell the cells apart. (`cloneSubtree` adds these to the transforms that would drop them.)
 */
const SAME_ROWS_ABOVE_FACET = [
  AggregateNode,
  BinNode,
  CalculateNode,
  FilterInvalidNode,
  FilterNode,
  FlattenTransformNode,
  FoldTransformNode,
  IdentifierNode,
  JoinAggregateTransformNode,
  LookupNode,
  OutputNode,
  ParseNode,
  StackNode,
  TimeUnitNode,
  WindowTransformNode,
];

/**
 * The data and field of each part of a domain, or undefined if a part does not come from data.
 */
function getDomainFields(domain: VgDomain): {data: string; field: string}[] | undefined {
  const parts: unknown[] = isDataRefUnionedDomain(domain)
    ? domain.fields
    : isFieldRefUnionDomain(domain)
      ? domain.fields.map((field) => ({data: domain.data, field}))
      : [domain];
  return parts.every((part) => isDataRefDomain(part) && isString(part.field))
    ? (parts as {data: string; field: string}[])
    : undefined;
}

/**
 * Warn if the categories of a domain that joins several fields or sources are counted for the first field only.
 */
function warnAboutFirstField(domain: VgDomain) {
  if (isFieldRefUnionDomain(domain)) {
    log.warn(log.message.FACETED_INDEPENDENT_SAME_SOURCE);
  } else if (isDataRefUnionedDomain(domain)) {
    const field = getFieldFromDomain(domain);
    log.warn(
      getDomainFields(domain)?.every((part) => part.field === field)
        ? log.message.FACETED_INDEPENDENT_SAME_FIELDS_DIFFERENT_SOURCES
        : log.message.FACETED_INDEPENDENT_DIFFERENT_SOURCES,
    );
  }
}

/**
 * Find the independent discrete scales with a step whose categories cannot be counted on the rows of the facet, as the
 * cells derive them from other rows (e.g. each layer has its own filter), and the data above the facet that has them.
 *
 * To be called after the optimization, before data gets its final names. Scales whose categories are not in data above
 * the facet are left out, as are all of a facet inside of another one. Their size is told from the rows of the facet.
 */
export function getFacetCategories(facet: FacetNode, isNested: boolean): FacetCategories[] {
  const {childModel} = facet;
  const {outputNodes} = childModel.component.data;
  const categories: FacetCategories[] = [];

  for (const channel of POSITION_SCALE_CHANNELS) {
    const scale = childModel.component.scales[channel];
    if (!scale || scale.merged || !hasDiscreteDomain(scale.get('type')) || !isVgRangeStep(scale.get('range'))) {
      continue;
    }

    const domain = assembleDomain(childModel, channel);
    const field = getFieldFromDomain(domain);
    const fields = isNested ? undefined : getDomainFields(domain);
    let isCountedByFacet = !!fields?.every((part) => part.field === field);
    const sources = fields?.map(({data, field: sourceField}): FacetCategorySource => {
      const nodes: DataFlowNode[] = [];
      let node: DataFlowNode = outputNodes[data];
      for (; node && !(node instanceof FacetNode); node = node.parent) {
        nodes.push(node);
      }
      if (node !== facet) {
        return undefined;
      }
      if (nodes.every((n) => n instanceof OutputNode)) {
        return {data: () => facet.data, field: sourceField};
      }
      isCountedByFacet = false;
      const copy = outputNodes[FACET_SCALE_PREFIX + data];
      return copy && nodes.every((n) => SAME_ROWS_ABOVE_FACET.some((type) => n instanceof type))
        ? {data: () => copy.getSource(), field: sourceField}
        : undefined;
    });

    if (isCountedByFacet) {
      continue;
    } else if (sources?.every((source) => source)) {
      const other = categories.find((c) => c.field === field);
      if (other) {
        // Both sizes read the same count.
        other.sources.push(...sources);
      } else {
        categories.push({name: childModel.getName(`${channel}_categories`), field, sources});
      }
    } else {
      warnAboutFirstField(domain);
    }
  }

  return categories;
}
