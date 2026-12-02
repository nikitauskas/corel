export interface GenerationProgress {
  step: number;
  totalSteps: number;
  label: string;
  detail?: string;
  percent: number;
}

export type OnProgressCallback = (progress: GenerationProgress) => void;

export function yieldToMain(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
      } else {
        resolve();
      }
    }, 0);
  });
}

/**
 * Returns an async helper that yields to the main thread whenever `budgetMs`
 * has elapsed since the last yield, keeping the UI responsive without adding
 * overhead to every single loop iteration.
 */
export function createTimeSlicedYielder(
  budgetMs = 16,
  signal?: AbortSignal,
): () => Promise<boolean> {
  let lastYield = performance.now();
  return async () => {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const now = performance.now();
    if (now - lastYield >= budgetMs) {
      await yieldToMain(signal);
      lastYield = performance.now();
      return true;
    }
    return false;
  };
}
