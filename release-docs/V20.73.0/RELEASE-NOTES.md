# V20.73.0 Release Notes

## Main fix

Make startup recovery safe under React StrictMode and prevent destructive world reset during render.

- Startup hydration/recovery is process-wide single-flight.
- Duplicate StrictMode effect execution joins the same Promise.
- Recovery failure remains fail-closed until page reload; no concurrent retry is started.
- The game UI waits for startup recovery to finish.
- A `PLAYING` state with empty story history no longer invokes `restartGame()` during render.

## Preserved

Dual-mode story and erotic interaction routing, cruise mode, narrative validation, turn transactions, scene persistence, spirit progression, world/faction/NPC systems, save schema, and speech/Fish Audio implementation are unchanged.

## Version / data

- Version: `20.73.0`
- Save schema: unchanged from V20.72.9.
- No save migration or database-name change.
