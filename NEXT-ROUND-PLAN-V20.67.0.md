# NEXT ROUND PLAN — V20.67.0

## Sole baseline

`VN-Simulator-V20.66.0-Numeric-Attribute-Growth-Rules-Candidate.zip`

Do not branch from V20.65.70 or older versions. Re-read V20.66.0 acceptance, formula inventory, protected hashes and all four game LCSE design references before editing.

## Roadmap stage

**V20.67.0 — Item, Equipment, Ability and Crafting Systems.** The goal is a coherent, extensible item/ability lifecycle that can support changing world backgrounds, technology, professions, social and production systems without inventing facts or bypassing current authorities.

## Required pre-edit audit — no coding before completion

1. Trace current Item Template / item instance representations, IDs, ownership, quantity/stacking, durability, inventory and system inventory Stores, equipment slots, transfer policies, item transactions and every active caller.
2. Trace `equipment.equip/unequip` and `item.transaction` from proposal through validation, transaction, event, authoritative Store update, derived-stat refresh and readback. Identify which steps are already atomic and which are only application-coordinated.
3. Trace ability learning sources, prerequisites, learn/forget/train/use/activate operations, cooldowns, skill EP, manuals/techniques and profession/aptitude dependencies. Preserve distinct cultivation/practice skills and life skills.
4. Trace crafting recipes/blueprints, material ownership and consumption, work-order state, output instance creation, failure compensation and all inventory readers.
5. Build a field-level authority matrix and old-save fixtures before changing schemas. Do not infer item identity from names or templates; do not infer committed ownership from a UI projection.
6. Run all V20.66 regressions and protected hashes before edits. Preserve current double-mode and content restrictions.

## Work packages

### P0 — Item template / instance and ownership lifecycle

- Define template identity separately from unique item-instance identity.
- Define authoritative owner/location, quantity, stack compatibility, durability and lifecycle state.
- Preserve existing saves and legacy item forms through additive, versioned, idempotent migration only when fixtures prove it safe.
- Register only complete operation contracts with stable identity, authoritative owner, command, transaction, event and readback. Draft/incomplete operations remain unregistered.
- Prove no item can be duplicated, silently disappear, be owned twice or appear without a valid creation/transfer event.

### P0 — Equipment transaction and derived attributes

- Validate slot compatibility, character qualification and item restrictions before mutation.
- Equip/unequip must keep the item ownership/location, equipment relation, derived character projection, event journal and transaction outcome consistent.
- On any failure, verify whole-operation rollback or an explicit recoverable compensation state.
- Reuse V20.66 versioned numeric rules for derived attributes. Do not add a second equipment-stat formula engine.
- Keep item identity and relationship semantics explicit; do not silently rewrite existing item ownership policy.

### P1 — Ability / skill lifecycle

- Formalize learn, upgrade/train, forget, activate/use and cooldown as distinct operations with their own prerequisites, costs, sources and readback.
- Preserve ability origin: manuals/techniques, teacher instruction, profession, academy/library or other existing source mechanisms.
- Keep cultivation/practice abilities separate from life-skill abilities where the current game schema already differentiates them.
- Never allow AI/narrative output to grant authoritative abilities or bypass eligibility.

### P1 — Crafting and material consumption

- Trace actual recipe/blueprint authority before modeling work orders.
- Material consumption and output instance creation must be in one transaction or a clearly defined Saga with idempotency and compensation.
- Validate recipe source, skill/profession requirements, facility/capacity and available quantities using existing game rules; do not fabricate a mature production system where source evidence is absent.

### P1 — World evolution and future extensibility

- Document how item/ability templates can evolve with world technology, professions, organizations, production and social structures.
- Keep genre/world profile data separate from universal item identity and lifecycle rules.
- Preserve the existing content restrictions: no monster/animal combat loop, no forbidden creature/spirit/occult themes, and no prohibited phrase templates from the roadmap.
- Do not start V20.68 combat-kernel work in this stage.

## Acceptance matrix

- Template ID vs instance ID; duplicate ID and name collisions.
- Ownership uniqueness, transfer and rollback; orphan item and ghost item prevention.
- Quantity, stack merge/split, durability, destruction and invalid types.
- Equip slot/qualification rejection, replacement/unequip atomicity, derived stat parity and readback.
- Ability source, prerequisites, learn/upgrade/forget/use/cooldown, invalid source and stale character version.
- Craft material depletion and output creation atomically; failure injection and replay idempotency.
- Old-save import, idempotent second migration and injected rollback; preserved raw fields.
- Preserve V20.66 numeric golden vectors, all protected mechanism hashes and every existing regression script.

## Protected boundaries

- No changes to existing dual-mode dispatch, action/story flow, AI provider dispatch or launcher/UI unless the roadmap explicitly requires a later separate stage.
- No changes to combat-round resolution (V20.68), payroll, relationship identity/cardinality semantics, NPC scheduling or save migration without field-level source audit and old-save fixtures.
- No AI-generated authoritative Store writes.
- No Vite investigation as a blocker. Build/browser/Windows verification must be reported honestly.

## Deliverables

A V20.67 candidate ZIP, baseline audit, item/ability ownership matrix, command/transaction/event/readback crosswalk, migration fixtures, golden differential tests, protected hashes, full individual test log, final acceptance and V20.68 plan.
