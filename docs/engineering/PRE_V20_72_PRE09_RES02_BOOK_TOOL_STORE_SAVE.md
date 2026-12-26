# PRE-09/RES-02 — Book and Tool catalog persistence

Parent checkpoint: e3bfb90fa33783e8c4cc611c042dd82b6022eb66bb580c4ddfee541afb226d2d. Depends on PRE-09/RES-01 metadata catalogs.

## Scope
- WorldStore owns separate book/tool metadata states and authoritative create (bulk), update, duplicate, activate and retire commands.
- Each command previews, checks catalog and profession revisions inside the mutation, validates readback and returns a clone.
- SaveBundle validates optional catalogs against the pinned profession library; older saves without these fields remain valid.
- No physical Item, inventory, study task, skill grant, facility instance or NPC behavior is created by this unit.

## Verification
- Dedicated test: command registration and revision/readback guards, empty catalog roundtrip, malformed state rejection and legacy absence.
- RES-01 covers nonempty domain catalog histories and policy. CI must pass strict TypeScript, build and regression suite before acceptance.
- Not PRE-09 or stage acceptance. Nonempty save roundtrip, reference bindings and UI remain separate units.
