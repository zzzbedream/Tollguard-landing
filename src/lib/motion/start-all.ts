/**
 * Starts a page's motion modules in order and returns one cleanup that stops them newest first.
 * When a setup throws, the modules already started are stopped before the error goes on, so a
 * half-started page keeps no orphaned triggers, listeners or smooth scrolling. A cleanup that
 * throws never stops the others from running. Once they all have, its error is logged, not
 * thrown: GSAP calls the cleanup from inside its own revert, which a throw would cut short.
 */

export type Cleanup = () => void;
export type Setup = () => Cleanup | undefined;

/** Runs every cleanup, newest first, and returns the errors they threw. */
function runAll(cleanups: readonly Cleanup[]): unknown[] {
  const errors: unknown[] = [];
  for (const cleanup of [...cleanups].reverse()) {
    try {
      cleanup();
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

function combine(errors: readonly unknown[], message: string): unknown {
  return errors.length === 1 ? errors[0] : new AggregateError(errors, message);
}

export function startAll(setups: readonly Setup[]): Cleanup {
  const cleanups: Cleanup[] = [];
  try {
    for (const setup of setups) {
      const cleanup = setup();
      if (cleanup) cleanups.push(cleanup);
    }
  } catch (error) {
    throw combine([error, ...runAll(cleanups)], 'Motion setup failed and its rollback did too');
  }

  return () => {
    const errors = runAll(cleanups);
    if (errors.length === 0) return;
    const error = combine(errors, 'Several motion modules failed to stop');
    console.error('[motion] Motion did not stop cleanly.', error);
  };
}
