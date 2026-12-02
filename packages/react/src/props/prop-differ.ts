import {
  AttributeAliases,
  PropertyProps,
  ReservedProps,
  SvgCamelAttributes
} from "../constants";
import { Namespace, OperationCode } from "../enums";

import { EventProps } from "./event-props";
import { StyleConverter } from "./style-converter";

import type { HostProps, Operation } from "../types";

/**
 * Converts changes in React props to page operations.
 */
class PropDiffer {
  /**
   * Computes the operations needed to go from one set of props to another.
   * @param id The renderer identifier of the element.
   * @param namespace The namespace of the element.
   * @param previous The props currently applied in the page.
   * @param next The props to apply.
   * @param initial Whether the element is being created in the page.
   * @returns The operations to send to the page.
   */
  public static diff(
    id: number,
    namespace: Namespace,
    previous: HostProps,
    next: HostProps,
    initial: boolean
  ): Array<Operation> {
    const operations: Array<Operation> = [];

    // Diff every prop present in either set
    const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
    for (const key of keys) {
      const before = previous[key];
      const after = next[key];

      // Skip props that did not change, or are handled elsewhere
      if (before === after) continue;
      if (ReservedProps.has(key)) continue;
      if (EventProps.parse(key)) continue;

      operations.push(
        ...this.diffProp(id, namespace, key, before, after, initial)
      );
    }

    // Diff the event types the element listens to
    operations.push(...this.diffListeners(id, previous, next));

    return operations;
  }

  /**
   * Computes the operations for a single prop.
   */
  private static diffProp(
    id: number,
    namespace: Namespace,
    key: string,
    before: unknown,
    after: unknown,
    initial: boolean
  ): Array<Operation> {
    // Styles are diffed per property
    if (key === "style") {
      return this.diffStyle(id, before, after);
    }

    // Raw HTML is set as the innerHTML property
    if (key === "dangerouslySetInnerHTML") {
      const html = (after as { __html?: string } | null)?.__html ?? "";
      return [[OperationCode.SetProperty, id, "innerHTML", html]];
    }

    // Default values are only applied when the element is created
    if (key === "defaultValue" || key === "defaultChecked") {
      if (!initial || after === undefined) return [];
      const name = key === "defaultValue" ? "value" : "checked";
      return [[OperationCode.SetProperty, id, name, after]];
    }

    // Some props are DOM properties, so they stay in sync with user input
    if (key in PropertyProps) {
      const value = after ?? PropertyProps[key];
      return [[OperationCode.SetProperty, id, key, value]];
    }

    return this.diffAttribute(id, namespace, key, after);
  }

  /**
   * Computes the operations for an attribute.
   */
  private static diffAttribute(
    id: number,
    namespace: Namespace,
    key: string,
    value: unknown
  ): Array<Operation> {
    const name = this.attributeName(key, namespace);

    // Functions and symbols can not be attributes
    if (typeof value === "function" || typeof value === "symbol") return [];

    // aria-* and data-* attributes keep boolean values as strings
    const stringly = name.startsWith("aria-") || name.startsWith("data-");

    // Remove missing and false attributes
    if (
      value === null ||
      value === undefined ||
      (value === false && !stringly)
    ) {
      return [[OperationCode.RemoveAttribute, id, name]];
    }

    // True is an empty attribute, such as `disabled`
    if (value === true && !stringly) {
      return [[OperationCode.SetAttribute, id, name, ""]];
    }

    return [[OperationCode.SetAttribute, id, name, String(value)]];
  }

  /**
   * Computes the operations for a style object.
   */
  private static diffStyle(
    id: number,
    before: unknown,
    after: unknown
  ): Array<Operation> {
    const operations: Array<Operation> = [];
    const previous = (before ?? {}) as Record<string, unknown>;
    const next = (after ?? {}) as Record<string, unknown>;

    // Remove the properties that are no longer set
    for (const key of Object.keys(previous)) {
      if (key in next) continue;
      operations.push([
        OperationCode.SetStyle,
        id,
        StyleConverter.property(key),
        ""
      ]);
    }

    // Set the properties that changed
    for (const [key, value] of Object.entries(next)) {
      if (previous[key] === value) continue;
      operations.push([
        OperationCode.SetStyle,
        id,
        StyleConverter.property(key),
        StyleConverter.value(key, value)
      ]);
    }

    return operations;
  }

  /**
   * Computes the listen and unlisten operations.
   */
  private static diffListeners(
    id: number,
    previous: HostProps,
    next: HostProps
  ): Array<Operation> {
    const operations: Array<Operation> = [];
    const before = EventProps.types(previous);
    const after = EventProps.types(next);

    for (const type of after) {
      if (!before.has(type)) operations.push([OperationCode.Listen, id, type]);
    }

    for (const type of before) {
      if (!after.has(type)) operations.push([OperationCode.Unlisten, id, type]);
    }

    return operations;
  }

  /**
   * Resolves the attribute name of a prop.
   */
  private static attributeName(key: string, namespace: Namespace): string {
    // Check for a known alias
    const alias = AttributeAliases[key];
    if (alias) return alias;

    // SVG attributes are mostly kebab-case
    if (namespace === Namespace.Svg && !SvgCamelAttributes.has(key)) {
      return key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
    }

    // HTML attributes are case-insensitive
    return key;
  }
}

export { PropDiffer };
