import { createContext } from "react";

import { HostContexts } from "../constants";
import { Namespace } from "../enums";
import { HostContainer, HostElement, HostNode, HostText } from "../nodes";

import { EventContext } from "./event-context";

import type { HostConfig } from "react-reconciler";
import type { HostContext, HostProps } from "../types";

/**
 * The host config types, in the order `HostConfig` expects them.
 */
type WebviewHostConfigType = HostConfig<
  string, // Type
  HostProps, // Props
  HostContainer, // Container
  HostElement, // Instance
  HostText, // TextInstance
  never, // ActivityInstance
  never, // SuspenseInstance
  never, // HydratableInstance
  never, // FormInstance
  HostElement, // PublicInstance
  HostContext, // HostContext
  never, // ChildSet
  ReturnType<typeof setTimeout>, // TimeoutHandle
  -1, // NoTimeout
  null, // TransitionStatus
  null, // SuspendedState
  null, // RendererInspectionConfig
  never, // FormStateMarkerInstance
  never, // HoistableRoot
  never // Resource
>;

/**
 * Resolves the namespace of an element's children.
 * @param parent The namespace of the parent.
 * @param type The tag name of the element.
 * @returns The namespace of the children.
 */
function childNamespace(parent: Namespace, type: string): Namespace {
  if (type === "svg") return Namespace.Svg;
  if (type === "math") return Namespace.MathMl;
  if (parent === Namespace.Svg && type === "foreignObject")
    return Namespace.Html;
  return parent;
}

/**
 * Resolves the namespace of an element itself.
 * @param parent The namespace of the parent.
 * @param type The tag name of the element.
 * @returns The namespace of the element.
 */
function ownNamespace(parent: Namespace, type: string): Namespace {
  if (type === "svg") return Namespace.Svg;
  if (type === "math") return Namespace.MathMl;
  return parent;
}

/**
 * Does nothing, used for the hooks this renderer does not need.
 */
function noop(): void {}

/**
 * The React host config of the webview renderer.
 *
 * It runs in mutation mode: React calls these hooks to build and update a
 * tree of host nodes, and the nodes turn each change into page operations.
 * Hydration, persistence, resources, singletons and view transitions are not
 * supported.
 */
const WebviewHostConfig = {
  rendererPackageName: "@palinurus/react",
  rendererVersion: "0.1.0",
  extraDevToolsConfig: null,

  // Feature flags
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  supportsResources: false,
  supportsSingletons: false,
  supportsTestSelectors: false,
  supportsMicrotasks: true,
  isPrimaryRenderer: true,
  warnsIfNotActing: false,

  // Scheduling
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  scheduleMicrotask: queueMicrotask,

  // Creation
  createInstance(type, props, container, context) {
    // <svg> and <math> start their own namespace
    const namespace = ownNamespace(context.namespace, type);
    return new HostElement(container, type, namespace, props);
  },

  createTextInstance(text, container) {
    return new HostText(container, text);
  },

  appendInitialChild(parent, child) {
    parent.appendChild(child);
  },

  finalizeInitialChildren(_instance, _type, props) {
    // Returning true calls commitMount once the element is in the page
    return props.autoFocus === true;
  },

  shouldSetTextContent() {
    // Text children are always created as text nodes
    return false;
  },

  getRootHostContext() {
    return HostContexts[Namespace.Html];
  },

  getChildHostContext(parent, type) {
    return HostContexts[childNamespace(parent.namespace, type)];
  },

  getPublicInstance(instance) {
    return instance as HostElement;
  },

  // Commit
  prepareForCommit() {
    return null;
  },

  resetAfterCommit(container) {
    container.flush();
  },

  preparePortalMount: noop,

  // Mutation
  appendChild(parent, child) {
    parent.appendChild(child);
  },

  appendChildToContainer(container, child) {
    container.appendChild(child);
  },

  insertBefore(parent, child, before) {
    parent.insertBefore(child, before as HostNode);
  },

  insertInContainerBefore(container, child, before) {
    container.insertBefore(child, before as HostNode);
  },

  removeChild(parent, child) {
    parent.removeChild(child as HostNode);
  },

  removeChildFromContainer(container, child) {
    container.removeChild(child as HostNode);
  },

  clearContainer(container) {
    container.clearChildren();
  },

  resetTextContent: noop,

  commitTextUpdate(text, _previous, next) {
    text.setText(next);
  },

  commitMount(instance) {
    // Only called for autoFocus elements
    instance.focus();
  },

  commitUpdate(instance, _type, _previous, next) {
    instance.update(next);
  },

  hideInstance(instance) {
    instance.setHidden(true);
  },

  unhideInstance(instance) {
    instance.setHidden(false);
  },

  hideTextInstance(text) {
    text.setHidden(true);
  },

  unhideTextInstance(text) {
    text.setHidden(false);
  },

  detachDeletedInstance: noop,

  // Priorities and events
  setCurrentUpdatePriority(priority) {
    EventContext.setPriority(priority);
  },

  getCurrentUpdatePriority() {
    return EventContext.getPriority();
  },

  resolveUpdatePriority() {
    return EventContext.resolvePriority();
  },

  resolveEventType() {
    return EventContext.eventType;
  },

  resolveEventTimeStamp() {
    return -1.1;
  },

  trackSchedulerEvent: noop,
  shouldAttemptEagerTransition: () => false,
  requestPostPaintCallback(callback) {
    setTimeout(() => callback(performance.now()), 0);
  },

  // Forms and transitions
  NotPendingTransition: null,
  HostTransitionContext: createContext<null>(null) as never,
  resetFormInstance: noop,

  // Suspensey commits, never suspend
  maySuspendCommit: () => false,
  maySuspendCommitOnUpdate: () => false,
  maySuspendCommitInSyncRender: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => null,
  suspendInstance: noop,
  suspendOnActiveViewTransition: noop,
  waitForCommitToBeReady: () => null,
  getSuspendedCommitReason: () => null,

  // Instance lookups, unused without react-dom
  getInstanceFromNode: () => null,
  getInstanceFromScope: () => null,
  prepareScopeUpdate: noop,
  beforeActiveInstanceBlur: noop,
  afterActiveInstanceBlur: noop,

  // Development logging
  bindToConsole(method, args) {
    const log = console[method as keyof Console] as (
      ...data: Array<unknown>
    ) => void;
    return log.bind(console, ...args);
  }
} satisfies Partial<WebviewHostConfigType>;

export { WebviewHostConfig, WebviewHostConfigType };
