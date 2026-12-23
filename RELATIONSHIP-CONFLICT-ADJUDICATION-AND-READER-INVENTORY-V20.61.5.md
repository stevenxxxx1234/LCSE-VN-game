# Relationship Conflict Adjudication and Reader Inventory — V20.61.5

## 1. Scope and result

This round continues V20.61 Relationship Authority preparation. It does **not** switch the authoritative relationship store, alter the persisted edge shape, register a production command, write a save, execute a migration or mint relation IDs.

New code: `domain/relationshipConflictAdjudication.ts`.

- Input: caller-supplied relationship/character snapshots.
- Output: immutable, read-only per-field evidence comparisons and a deterministic snapshot fingerprint.
- Runtime integration: `NONE`.
- Conflict resolution: manual evidence review required.
- Fixture scope: caller-supplied/synthetic snapshot only.

## 2. Field-by-field conflict cases

### 2.1 `aToB` / `bToA` versus Character affinity rows

The comparison maps `edge.aToB` to the exact `edge.a → edge.b` direction and `edge.bToA` to `edge.b → edge.a`. It never assumes symmetry, averages directions, fills a missing direction from its inverse, or converts an absent row to zero.

- One matching finite row and the same finite edge value: `AGREES`.
- Different values or duplicate rows for one directed Character pair: `CONFLICT`.
- Missing edge direction, missing Character affinity array/row, invalid value, or unresolved endpoints: `UNKNOWN`.
- An explicit numeric zero remains present and distinguishable from an absent field.
- If an endpoint display name identifies more than one supplied Character snapshot, the comparison remains `UNKNOWN`; it does not select the first/last record or claim P_id identity.

This is an evidence comparison, not an authority decision. It does not adjust the current `useRelationStore` key or the existing direction-preserving rename behavior.

### 2.2 `RelationEdge.tags` versus `Character.relationships`

The raw strings and duplicate counts are retained. Comparison ignores array ordering only; it does not normalize case, trim raw values, merge aliases, infer labels or use last-row-wins.

A Character relationship row whose `type` is empty or whitespace-only is reported as a draft editor row. `CharacterScreen.tsx` explicitly creates such a row before the user chooses a type. Its presence therefore returns `UNKNOWN` for tag adjudication and it is never promoted to a confirmed edge tag by this module.

### 2.3 `met` versus Character row presence

These are `NOT_COMPARABLE` semantic dimensions. `met` is the current acquaintance/meeting marker. Character-side affinity row presence can represent compatibility state or an explicit zero-valued directional entry; typed relationship row presence has another meaning. None can be inferred from the other.

### 2.4 `sources` versus event provenance

`RelationEdge.sources` is free-text source metadata. It is not an event ID, causal chain, immutable evidence reference or event timestamp. Values such as `meet` or `character-projection` cannot identify a unique DomainEvent. The review marks the fields `NOT_COMPARABLE` and never synthesizes `sourceEventId`.

## 3. Production reader inventory discovered in source

| Source | Reader / role | Observed semantics |
|---|---|---|
| `services/authoritativeRelationshipService.ts` | `getRelationTypes` | Reads the Character-side `relationships` rows; does not derive its return value from edge tags. |
| `domain/relationshipBonusRules.ts` | `getMarriageExclusivityError` | Checks both Character-side rows and edge tags. Existing male-multiple-wives / female-one-husband behavior is protected. |
| `services/abilityService.ts` | `spouseOrPartner` | Skill-teaching admission checks spouse/partner labels in `RelationEdge.tags` and reads directional affinity. |
| `domain/characterPolicyRules.ts` | `assertCharacterRelationshipProjectionAllowed` | Checks target-row presence in Character relationships/affinities; even an empty type row with a target can be relevant to this policy guard. |
| `services/characterPolicyService.ts` | `setCharacterProtagonistExclusive` | Clears both Character relationship/affinity rows and the corresponding Edge as a protected policy-transaction side effect. |
| `components/CharacterScreen.tsx` | relationship editor | Displays Character rows and can create an initially empty `type` editor row. |

The current readers do not form a single interchangeable read model. A future migration must preserve each reader's semantic contract until its replacement is explicitly tested.

## 4. Character payload ingress inventory

The inventory deliberately distinguishes an ingress capable of receiving a full object from proof that a specific historical payload contained relationship fields.

| Source | Entry | Evidence status |
|---|---|---|
| `stores/useCharacterStore.ts` | `_internal_setProtagonist` | Accepts a full Character object; its `character.create` command summary records `displayName`, not all payload fields. |
| `stores/useCharacterStore.ts` | `_internal_addOrUpdateCharacter` | Accepts a full Character object including optional `relationships` / `affinities`; its command summary records `displayName`, not the complete payload. |
| `services/templateApplier.ts` | `applyConfirmedTemplateInternal` | AI protagonist payload may supply `relationships` and `affinities`; NPC `relationToProtagonist` creates a Character row and later calls `syncRelationshipPair`; outer initialization is a compound transaction. |
| `services/characterLifecycle.ts` | `createCharacterFromTempForm` | A forged Character is passed to `_internal_addOrUpdateCharacter`; the outer event summary records name/gender/source, while the payload itself is not summarized field-by-field. This means “possible payload entrance”, not proof the generator supplied relationship fields. |
| `services/actionHandler.ts` | `startGame` opening branch | No-template initialization can use protagonist relationship context to seed zero-valued reciprocal affinity rows; template initialization calls the template path. It then synchronizes relation projections. |
| `services/actionHandler.ts` | `processSimulationAction` | AI-produced `newNpcs` are sanitized and upserted as full Character objects. The event summary cannot prove their actual relationship contents. |
| `services/factionIdentityService.ts` | `forgeCharacter` result | Generated faction NPC data is spread into a Character upsert. Actual social fields depend on the returned payload; not inferable from the command summary. |
| `services/actionHandler.ts` | `_ensureCharacterExists` | Placeholder creation in this path explicitly starts with name/gender/followed state only; this call site alone is not evidence of relationship payload. |

The first two Store entry points are the exact origins already flagged in V20.61.4. Additional outer workflow events may wrap them, but command summaries do not expose the complete nested Character object.

## 5. Command, transaction and journal boundary

- `executeAuthoritativeMutation` checks idempotency before preflight side effects. A nested mutation joins the active parent transaction; it is still command-validated and event-journaled. A standalone mutation creates its own transaction lifecycle.
- Template application performs its internal world/character/relationship operations from `beforeExecute` inside the `world.initialize` transaction; the parent command itself summarizes template names/factions, not full Character payload fields.
- `gameCommandExecutor` commit observation creates DomainEvents from commands/results. It records command-level summaries, not per-edge before/after snapshots.
- `domainEventJournal` has a 20,000-record retention cap and an asynchronous persistence queue. `flushDomainEventJournal()` waits for that queue and throws when the last persistence operation failed.
- `commitTurnTransaction` drains pending storage writes and the journal, marks the snapshot committed, persists the history state, then updates event transaction status to committed and flushes again.
- `rollbackTurnTransaction` restores the snapshot, drains writes, clears process-local idempotency cache, marks that transaction's events rolled back, flushes, then removes the recovery snapshot. A failed restore retains the recovery snapshot/lock rather than pretending rollback completed.

These code paths establish the intended commit/rollback sequence, but no new live browser/IndexedDB failure-injection or real-save rollback rehearsal was performed in this round. Source inspection is not empirical proof of every storage failure mode.

## 6. Stable identity and lifecycle boundary

The current Edge ID/Map key remains the sorted display-name pair joined by `::`, not a durable `RelationId`. Rename rekeys that pair and preserves direction by swapping the values if endpoint ordering reverses. This round does not mint IDs, change keys, define a generation counter, or decide whether a relationship after purge/name reuse is the same historical relation.

`met`, `tags`, `sources`, `aToB`, `bToA`, Character fields and save schema are unchanged. Dormant `relationshipSync` / `migrateFromCharacters` compatibility code is untouched.

## 7. Synthetic verification

V279 exercises:

1. two independent directed affinities;
2. reversed endpoint order and direction mapping;
3. asymmetric value conflict;
4. missing versus explicit zero;
5. duplicate directed rows;
6. exact raw tag strings and duplicates;
7. empty UI draft relationship rows;
8. duplicate display-name candidates remain unresolved under P_id;
9. `met` / row presence and `sources` / event provenance non-comparability;
10. stable snapshot fingerprint, source-change invalidation, immutability;
11. synthetic rollback and `OUTCOME_UNKNOWN` states that never permit execution or a commit claim;
12. source paths and key reader/ingress symbols.

The fingerprint is non-cryptographic FNV-1a-32 over UTF-16 code units. It is a deterministic fixture-change signal only, not a SHA-256 integrity assertion, provenance proof or authenticity guarantee.

## 8. Decision

V20.61.5 remains `PARTIAL_DUAL_SOURCE_REMAINS`. No production authority has been selected. No migration is executable. V20.62 GoalContract runtime remains deferred until relation identity, field-level decision policy, complete transactional proof, Readback and real-save compatibility evidence meet the roadmap exit gates.
