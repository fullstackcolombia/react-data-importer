/**
 * Cooperative scheduling for long reads (RD-04): work is sliced by elapsed time, not by row
 * count, so wide and narrow files block the page equally little.
 */

const SLICE_MS = 12;

interface YieldingScheduler {
  yield?: () => Promise<void>;
}

/** Gives the event loop a turn without the 4 ms clamp of nested `setTimeout`. */
function yieldToHost(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: YieldingScheduler };
  if (scheduler?.yield) return scheduler.yield();
  if (typeof MessageChannel === 'undefined') {
    return new Promise((resolve) => setTimeout(resolve));
  }
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

export interface Task {
  /** Rejects with `AbortError` if cancelled; yields when the current slice is used up. */
  checkpoint(): Promise<void>;
  report(fraction: number): void;
}

/** Creates the scheduling context of one read. */
export function createTask(signal?: AbortSignal, onProgress?: (fraction: number) => void): Task {
  let sliceStart = performance.now();
  let reported = 0;
  const throwIfAborted = () => {
    if (signal?.aborted) throw new DOMException('The read was aborted.', 'AbortError');
  };
  return {
    async checkpoint() {
      throwIfAborted();
      if (performance.now() - sliceStart < SLICE_MS) return;
      await yieldToHost();
      sliceStart = performance.now();
      throwIfAborted();
    },
    report(fraction) {
      const next = Math.min(1, fraction);
      if (next <= reported) return;
      reported = next;
      onProgress?.(next);
    },
  };
}
