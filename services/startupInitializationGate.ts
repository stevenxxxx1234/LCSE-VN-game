/**
 * React StrictMode replays mount effects in development. Startup recovery is not
 * a render effect: it can reconcile durable journals and rollback snapshots.
 * Keep one process-wide promise so every caller joins the same recovery run.
 * A rejected run stays rejected until page reload; callers must not race a
 * second recovery attempt over an uncertain persistent state.
 */
export function createSingleFlightInitialization<T>() {
  let initialization: Promise<T> | null = null;

  return (run: () => Promise<T>): Promise<T> => {
    if (!initialization) {
      initialization = Promise.resolve().then(run);
    }
    return initialization;
  };
}
