import type { Operation } from "../types";
import type { HostContainer } from "./host-container";
import type { HostParent } from "./host-parent";

/**
 * Represents a node in the host tree, mirrored by a DOM node in the page.
 *
 * Nodes are created detached. Operations are only sent once a node is
 * mounted, which happens when it is attached to a mounted parent.
 */
abstract class HostNode {
  /**
   * The renderer identifier of the node, shared with the page.
   */
  public readonly id: number;

  /**
   * The root container the node belongs to.
   */
  public readonly container: HostContainer;

  /**
   * The parent of the node, if attached.
   */
  public parent: HostParent | null = null;

  /**
   * Whether the node exists in the page.
   */
  public mounted = false;

  /**
   * Creates a new host node.
   * @param container The root container the node belongs to, or null if the
   * node is the root container itself.
   * @param id The renderer identifier, allocated from the container if omitted.
   */
  public constructor(container: HostContainer | null, id?: number) {
    this.container = container ?? (this as unknown as HostContainer);
    this.id = id ?? this.container.allocateId();
  }

  /**
   * Creates the node, and its descendants, in the page.
   */
  public abstract mount(): void;

  /**
   * Marks the node, and its descendants, as removed from the page.
   */
  public unmount(): void {
    this.mounted = false;
  }

  /**
   * Sends an operation to the page, if the node is mounted.
   * @param operation The operation to send.
   */
  protected send(operation: Operation): void {
    if (this.mounted) this.container.enqueue(operation);
  }
}

export { HostNode };
