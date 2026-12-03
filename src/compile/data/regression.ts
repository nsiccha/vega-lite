import {RegressionTransform as VgRegressionTransform} from 'vega';
import {RegressionTransform} from '../../transform.js';
import {duplicate, hash, removePathFromField} from '../../util.js';
import {DataFlowNode} from './dataflow.js';

/**
 * A class for regression transform nodes
 */
export class RegressionTransformNode extends DataFlowNode {
  public clone() {
    return new RegressionTransformNode(null, duplicate(this.transform));
  }

  constructor(
    parent: DataFlowNode,
    private transform: RegressionTransform,
  ) {
    super(parent);
    this.transform = duplicate(transform); // duplicate to prevent side effects
    const specifiedAs = this.transform.as ?? [undefined, undefined];
    // Output fields are named like the input fields, without the escapes of the field references.
    this.transform.as = [
      specifiedAs[0] ?? removePathFromField(transform.on),
      specifiedAs[1] ?? removePathFromField(transform.regression),
    ];
  }

  public dependentFields() {
    return new Set([this.transform.regression, this.transform.on, ...(this.transform.groupby ?? [])]);
  }

  public producedFields() {
    return new Set(this.transform.as);
  }

  public hash() {
    return `RegressionTransform ${hash(this.transform)}`;
  }

  public assemble(): VgRegressionTransform {
    const {regression, on, ...rest} = this.transform;
    const result: VgRegressionTransform = {
      type: 'regression',
      x: on,
      y: regression,
      ...rest,
    };
    return result;
  }
}
