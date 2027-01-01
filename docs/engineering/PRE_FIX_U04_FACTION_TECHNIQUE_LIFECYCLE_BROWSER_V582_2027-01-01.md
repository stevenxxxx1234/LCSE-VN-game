# PRE-FIX-U04 / V582 — Real FactionScreen catalog lifecycle browser acceptance

- Canonical owner: U04 / PRE-R04; extends V578/V579/V580a/V580b.
- Adds a Chromium test that mounts the actual FactionScreen with two authoritative factions and a real protagonist actor.
- The player selects faction B, opens “从统一功法库添加”, chooses a definition from the canonical library and verifies the technique offer plus linked book snapshot are created.
- The player opens the actual unified technique library editor, saves a new immutable definition version, and the test verifies both faction A and B technique offers and book snapshots advance to the same exact version/name.
- The player removes the association from B and verifies A and the active shared definition remain. Removing the final A association then verifies both offer/book links and the unreferenced definition are safely deleted.
- The browser workflow is added to the full remediation acceptance workflow after Playwright/Chromium installation.
- Coverage correction: V580b only directly seeds one faction and tests SaveBundle/backup roundtrip; it is not UI add/edit/remove coverage. V582 is the first actual FactionScreen interaction test. Do not mark U04 closed until the full workflow passes and save/load roundtrip of edited/removed entries is verified.
