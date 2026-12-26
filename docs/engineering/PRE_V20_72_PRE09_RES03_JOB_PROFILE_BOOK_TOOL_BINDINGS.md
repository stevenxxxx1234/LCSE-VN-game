# PRE-09/RES-03 — Job Profile Book/Tool reference resolution

Parent: a58c9bca90bc5972a593647021c25b039e2ca5a4265df98045c30d21c23a52cb. Extends V488 reference bindings, not a second reference authority.

- Resolve required book/tool IDs against their materialized catalogs, using the existing RESOLVED / UNKNOWN / CONFLICT semantics.
- Missing definitions remain UNKNOWN; retired or differently owned definitions conflict; different profession versions remain UNKNOWN.
- Book/tool mutations use the same preview, commit and readback cross-catalog guard as other profession resources. SaveBundle checks the same references.
- No physical Item, tool instance, skill grant, study task or employment is created.

## Verification
Dedicated integration test covers absent and materialized targets, retirement conflict, SaveBundle roundtrip and existing V488 regressions. CI required. Not PRE-09 or stage acceptance.
