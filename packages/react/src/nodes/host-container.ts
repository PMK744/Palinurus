import { RootContainerId } from "../constants";
import { OperationCode } from "../enums";

import { HostParent } from "./host-parent";

import type { Operation } from "../types";
import type { HostElement } from "./host-element";

/**
 * The function that delivers a batch of operations to the page.
 */
type OperationSink = (operations: Array<Operation>) => void;

/**
 * Represents the root container React renders into.
 *
 * The container is mounted while the page runtime is ready. Operations are
 * collected during a commit and sent to the page as one batch.
 */
class HostContainer extends HostParent {
  /**
   * The function that delivers operations to the page.
   */
  private readonly sink: OperationSink;

  /**
   * The operations waiting to be sent.
   */
  private queue: Array<Operation> = [];

  /**
   * Whether a flush is scheduled.
   */
  private scheduled = false;

  /**
   * The next renderer identifier to allocate.
   */
  private nextId = RootContainerId + 1;

  /**
   * The mounted elements, keyed by renderer identifier.
   */
  public readonly elements = new Map<number, HostElement>();

  /**
   * Creates a new root container.
   * @param sink The function that delivers operations to the page.
   */
  public constructor(sink: OperationSink) {
    super(null, RootContainerId);
    this.sink = sink;
  }

  /**
   * Allocates a new renderer identifier.
   * @returns The identifier.
   */
  public allocateId(): number {
    return this.nextId++;
  }

  /**
   * Registers a mounted element, so events can be routed to it.
   * @param element The element.
   */
  public register(element: HostElement): void {
    this.elements.set(element.id, element);
  }

  /**
   * Unregisters an element removed from the page.
   * @param element The element.
   */
  public unregister(element: HostElement): void {
    this.elements.delete(element.id);
  }

  /**
   * Sends the whole tree to the page, replacing what it shows.
   * Called when the page runtime (re)loads.
   */
  public mount(): void {
    // Forget what the previous page had
    this.unmount();
    this.queue = [];

    // Recreate the tree from scratch
    this.mounted = true;
    this.send([OperationCode.Clear]);
    this.mountChildren();
    this.flush();
  }

  /**
   * Queues an operation, sent at the end of the current task.
   * @param operation The operation.
   */
  public enqueue(operation: Operation): void {
    this.queue.push(operation);

    // Schedule a flush if one is not already pending
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => this.flush());
  }

  /**
   * Sends the queued operations to the page.
   */
  public flush(): void {
    this.scheduled = false;
    if (this.queue.length === 0) return;

    // Swap the queue before sending, in case the sink enqueues more
    const operations = this.queue;
    this.queue = [];
    this.sink(operations);
  }
}

export { HostContainer, OperationSink };
