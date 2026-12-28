# PRE-09/RES-07-A — Typed physical Profession Tool binding ledger

## Purpose and boundaries
RES-07-A establishes a separate, append-only binding history for portable physical Profession Tool item instances. It does not treat a Tool Definition as proof that an item exists or that a Character owns it.

## Delivered rules
- A binding pins one physical item ID to an exact active Tool Definition version and its exact Profession Definition version.
- Binding history captures the Tool kind and lifecycle facts at bind time, item fingerprint, actor identity and world hour.
- Bind/unbind transitions are append-only, versioned and checked for chronology, duplicate active bindings, fingerprint consistency and exact catalog references.
- Only portable physical Tool kinds (hand-tool, instrument, specialized-equipment) can be bound to inventory item instances.
- workstation and software-tool are not coerced into physical items; until a separate Facility/license evidence source exists, their enrollment evidence remains UNKNOWN.
- Enrollment evidence distinguishes missing evidence (UNKNOWN), contradictory or tampered evidence (CONFLICT), and a resolved inventory ownership snapshot. Ownership transfer does not mutate or erase the binding history.

## Verification
Run #1363 / 52400110004 passed the full configured workflow at the RES-07-A source HEAD. The dedicated test covers bind/unbind chronology, exact version pins, physical item category/type, duplicate identity, fingerprint mutation, legacy evidence boundaries and non-portable Tool kinds.

## Not included
No inventory-authoritative service, WorldStore/SaveBundle/Undo persistence, item destruction guard, UI binding controls, or workstation/software Facility/license evidence was claimed in A. Those are separate units RES-07-B and RES-07-C or later.
