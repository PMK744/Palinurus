import { OperationCode } from "../enums";

import { HostNode } from "./host-node";

/**
 * Represents a host node that can have children.
 */
abstract class HostParent extends HostNode {
  /**
   * The children of the node, in order.
   */
  public readonly children: Array<HostNode> = [];

  /**
   * Appends a child, moving it if it is already a child.
   * @param child The child to append.
   */
  public appendChild(child: HostNode): void {
    // Detach the child from its current position
    this.detach(child);

    // Attach the child at the end
    this.children.push(child);
    child.parent = this;

    // Mirror the change in the page
    this.attach(child);
    this.send([OperationCode.Append, this.id, child.id]);
  }

  /**
   * Inserts a child before a sibling, moving it if it is already a child.
   * @param child The child to insert.
   * @param before The sibling to insert before.
   */
  public insertBefore(child: HostNode, before: HostNode): void {
    // Detach the child from its current position
    this.detach(child);

    // Attach the child before the sibling
    const index = this.children.indexOf(before);
    this.children.splice(index === -1 ? this.children.length : index, 0, child);
    child.parent = this;

    // Mirror the change in the page
    this.attach(child);
    this.send([OperationCode.Insert, this.id, child.id, before.id]);
  }

  /**
   * Removes a child.
   * @param child The child to remove.
   */
  public removeChild(child: HostNode): void {
    // Detach the child
    this.detach(child);
    child.parent = null;

    // Mirror the change in the page
    if (!child.mounted) return;
    this.send([OperationCode.Remove, this.id, child.id]);
    child.unmount();
  }

  /**
   * Removes every child.
   */
  public clearChildren(): void {
    for (const child of [...this.children]) this.removeChild(child);
  }

  public override unmount(): void {
    super.unmount();
    for (const child of this.children) child.unmount();
  }

  /**
   * Creates every child in the page and appends it.
   */
  protected mountChildren(): void {
    for (const child of this.children) {
      child.mount();
      this.send([OperationCode.Append, this.id, child.id]);
    }
  }

  /**
   * Removes a child from the children array, if present.
   */
  private detach(child: HostNode): void {
    const index = this.children.indexOf(child);
    if (index !== -1) this.children.splice(index, 1);
  }

  /**
   * Creates a newly attached child in the page, if this node is mounted.
   */
  private attach(child: HostNode): void {
    if (this.mounted && !child.mounted) child.mount();
  }
}

export { HostParent };
