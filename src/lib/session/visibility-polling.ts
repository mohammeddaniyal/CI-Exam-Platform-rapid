export interface VisibilityPollerOptions {
  /** Polling interval while the document is visible. */
  intervalMs: number;
  /** Async poll handler; returning a Promise prevents overlapping triggers. */
  onPoll: () => Promise<void> | void;
  /** Defaults to `() => typeof document !== 'undefined' && document.hidden`. */
  isHidden?: () => boolean;
  /** Optional custom visibility subscription for deterministic testing outside the DOM. */
  subscribeVisibility?: (onChange: () => void) => () => void;
}

/**
 * Coordinates periodic polling with page visibility and in-flight deduplication:
 * - Skips scheduled polls while the tab/document is hidden.
 * - Triggers an immediate refresh when the document returns to visible.
 * - Prevents overlapping polls when an earlier request is still in flight.
 * - Exposes a cleanup callback removing timers and listeners cleanly.
 */
export function startVisibilityAwarePoller(options: VisibilityPollerOptions): () => void {
  const {
    intervalMs,
    onPoll,
    isHidden = () => typeof document !== 'undefined' && Boolean(document.hidden),
    subscribeVisibility,
  } = options;

  let disposed = false;
  let inFlight = false;

  const triggerPoll = () => {
    if (disposed || inFlight || isHidden()) return;
    inFlight = true;
    Promise.resolve()
      .then(() => onPoll())
      .catch(() => {
        // Callers handle error presentation; keep poller resilient across transient failures
      })
      .finally(() => {
        inFlight = false;
      });
  };

  const timerId = setInterval(triggerPoll, intervalMs);

  const handleVisibilityChange = () => {
    if (!disposed && !isHidden()) {
      triggerPoll();
    }
  };

  let unsubscribeVisibility: () => void = () => {};
  if (subscribeVisibility) {
    unsubscribeVisibility = subscribeVisibility(handleVisibilityChange);
  } else if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    unsubscribeVisibility = () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }

  return () => {
    disposed = true;
    clearInterval(timerId);
    unsubscribeVisibility();
  };
}
