import { OperationCode } from "../enums";

import { HostNode } from "./host-node";

import type { HostContainer } from "./host-container";

/**
 * Represents a text node.
 */
class HostText extends HostNode {
  /**
   * The content of the text node.
   */
  public text: string;

  /**
   * Whether the text is hidden by a suspended boundary.
   */
  public hidden = false;

  /**
   * Creates a new text node.
   * @param container The root container the node belongs to.
   * @param text The content of the text node.
   */
  public constructor(container: HostContainer, text: string) {
    super(container);
    this.text = text;
  }

  public mount(): void {
    this.mounted = true;
    this.send([OperationCode.CreateText, this.id, this.visibleText()]);
  }

  /**
   * Sets the content of the text node.
   * @param text The new content.
   */
  public setText(text: string): void {
    this.text = text;
    this.send([OperationCode.SetText, this.id, this.visibleText()]);
  }

  /**
   * Hides or shows the text.
   * @param hidden Whether the text is hidden.
   */
  public setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.send([OperationCode.SetText, this.id, this.visibleText()]);
  }

  /**
   * Gets the text shown in the page.
   */
  private visibleText(): string {
    return this.hidden ? "" : this.text;
  }
}

export { HostText };
