# PRE-09/RES-04 — Book and Tool metadata editor
Parent: 18dce2f3b8e7309384ac76cc774179c1f988d8ab028901baa458b6d8dbcf2d98. Builds on RES-01–03, not a new catalog authority.

- Shared typed editor for book and tool definitions, opened from the profession library.
- Manual draft template, registered profession ID checks, JSON editing, atomic bulk creation, duplicate, activate, retire, retired visibility and error feedback.
- All writes go through WorldStore commands; catalog validation and profession snapshot binding remain authoritative.
- Does not create physical items, inventory, learning tasks or NPC skills.
- Verification: UI wiring test plus strict TypeScript, build and regression CI. Browser acceptance and PRE-09 stage closure remain outstanding.
