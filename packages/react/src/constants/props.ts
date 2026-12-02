/**
 * Props handled by React itself, never sent to the page.
 */
const ReservedProps = new Set([
  "children",
  "key",
  "ref",
  "suppressContentEditableWarning",
  "suppressHydrationWarning"
]);

/**
 * Props applied as DOM properties instead of attributes, so they stay in
 * sync with user input.
 */
const PropertyProps: Record<string, unknown> = {
  value: "",
  checked: false,
  selected: false,
  muted: false,
  indeterminate: false
};

/**
 * React prop names that differ from their HTML attribute names.
 */
const AttributeAliases: Record<string, string> = {
  className: "class",
  htmlFor: "for",
  acceptCharset: "accept-charset",
  httpEquiv: "http-equiv",
  xlinkHref: "href"
};

/**
 * SVG attributes that are camel-cased in the DOM, all other camel-cased SVG
 * props are converted to kebab-case (`strokeWidth` to `stroke-width`).
 */
const SvgCamelAttributes = new Set([
  "attributeName",
  "attributeType",
  "baseFrequency",
  "calcMode",
  "clipPathUnits",
  "diffuseConstant",
  "edgeMode",
  "filterUnits",
  "gradientTransform",
  "gradientUnits",
  "kernelMatrix",
  "kernelUnitLength",
  "keyPoints",
  "keySplines",
  "keyTimes",
  "lengthAdjust",
  "limitingConeAngle",
  "markerHeight",
  "markerUnits",
  "markerWidth",
  "maskContentUnits",
  "maskUnits",
  "numOctaves",
  "pathLength",
  "patternContentUnits",
  "patternTransform",
  "patternUnits",
  "pointsAtX",
  "pointsAtY",
  "pointsAtZ",
  "preserveAlpha",
  "preserveAspectRatio",
  "primitiveUnits",
  "refX",
  "refY",
  "repeatCount",
  "repeatDur",
  "specularConstant",
  "specularExponent",
  "spreadMethod",
  "startOffset",
  "stdDeviation",
  "stitchTiles",
  "surfaceScale",
  "tableValues",
  "targetX",
  "targetY",
  "textLength",
  "viewBox",
  "xChannelSelector",
  "yChannelSelector"
]);

/**
 * Style properties that accept plain numbers, all other numeric style values
 * are suffixed with `px`.
 */
const UnitlessStyles = new Set([
  "animationIterationCount",
  "aspectRatio",
  "columnCount",
  "columns",
  "fillOpacity",
  "flex",
  "flexGrow",
  "flexShrink",
  "floodOpacity",
  "fontWeight",
  "gridArea",
  "gridColumn",
  "gridColumnEnd",
  "gridColumnStart",
  "gridRow",
  "gridRowEnd",
  "gridRowStart",
  "lineClamp",
  "lineHeight",
  "opacity",
  "order",
  "orphans",
  "scale",
  "stopOpacity",
  "strokeDasharray",
  "strokeDashoffset",
  "strokeMiterlimit",
  "strokeOpacity",
  "strokeWidth",
  "tabSize",
  "widows",
  "zIndex",
  "zoom"
]);

export {
  ReservedProps,
  PropertyProps,
  AttributeAliases,
  SvgCamelAttributes,
  UnitlessStyles
};
