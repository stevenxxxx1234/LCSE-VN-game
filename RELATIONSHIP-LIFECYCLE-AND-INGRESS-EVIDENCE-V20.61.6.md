# Relationship Lifecycle and Ingress Evidence — V20.61.6

## Purpose and evidence standard

This inventory records source-confirmed call paths, not guessed historical payload contents. A function accepting a complete `Character` or partial update is evidence that fields *can* enter that path; it is not proof that every AI response, template, save, or prior runtime call actually included `relationships` or `affinities`. Command parameters and DomainEvent summaries are not complete object snapshots.

The implementation is the evidence source. This audit is read-only and does not connect to production stores, services, commands, journal writes, save hydration, or gameplay execution.

## Character ingress and update paths

| Path | Confirmed source behavior | Evidence limit |
|---|---|---|
| `services/templateApplier.ts:applyConfirmedTemplateInternal` | Template protagonist payload can carry `relationships`/`affinities`; template NPC `relationToProtagonist` is transformed into Character relationships and passed through `syncRelationshipPair` inside `world.initialize`. | Actual per-template field values require a real template/payload sample. |
| `services/actionHandler.ts:startGame` | `world.initialize` resets/bootstrap writes in one parent transaction; template and no-template paths differ. In the no-template path, protagonist relationship declarations can create reciprocal zero-value affinity rows for scene NPCs, then a relation projection reconciliation runs. | A scene-name summary is not a full Character payload. Zero rows are intentional first-acquaintance evidence and must not be discarded as empty values. |
| `services/actionHandler.ts:_ensureCharacterExists` | Missing scene NPCs first receive a minimal placeholder with name, gender, and follow flag. | Placeholder construction itself does not create an acquaintance. |
| `services/actionHandler.ts:_fleshOutNpcDetails` | Existing placeholder/under-described NPC receives a `forgeCharacter` partial/full data candidate. Stale AI `characterId` and `entityVersion` are removed; existing identity is restored; sanitized data is committed through `updateCharacterAuthoritatively`. | This is an existing-identity update, not a new Character create. The command/event summary does not prove whether each response included relation fields. AI generation failure keeps the placeholder. |
| `services/actionHandler.ts:processSimulationAction` | `simulateWorldAction` can return a `protagonistUpdate` partial patch and `newNpcs` full Character objects. | The actual generated field set is runtime data; command summaries cannot establish it. |
| `services/actionHandler.ts:processAdjudicationAction` | `adjudicateInteractionAction` can return `protagonistUpdate` and multiple `targetsUpdate` patches; each update enters `_internal_updateCharacter`. | It is a candidate update path; it does not make the model an authority for relationship facts. |
| `components/CharacterScreen.tsx:CharacterDetailView` | Manual editor can add a Character-side blank relationship draft row, then input edits/deletes call `syncRelationshipPair`; blank values are filtered before sync. | Empty draft rows are not confirmed typed relationships and are intentionally retained by the UI editing model. |
| `services/factionIdentityService.ts:generateFactionMember` | `forgeCharacter` output is spread into `_internal_addOrUpdateCharacter` inside an organization transaction. | Faction membership and role assignments are separate organizational facts, not interpersonal relation tags. |
| `services/characterLifecycle.ts:createCharacterFromTempForm` | A newly forged Character has stale `characterId`/`entityVersion` removed and is committed in `character.create`. A previously purged display name may be reused with a fresh identity. | Command summary records display name/gender/source, not all payload fields. Name reuse is not identity continuity. |
| `stores/useCharacterStore.ts:_internal_setProtagonist` | Accepts full Character payload, allocates a new CharacterId and records a compact command summary. | Summary does not expose payload relation fields. |
| `stores/useCharacterStore.ts:_internal_addOrUpdateCharacter` | Accepts full Character payload, preserves an existing CharacterId on update, applies relationship projection policy guards and sanitization, then writes the ECS entity. | Its event parameters summarize display name; they are not a payload archive. |
| `services/ecsManager.ts:fromJSON` | Hydrates the full serialized Character component, validates identity/name collisions, and normalizes affinity rows. | No authentic historic save fixture was supplied; this source inspection is not a compatibility proof. |
| `domain/saveBundlePreflight.ts` | Bundle preflight normalizes the ECS Character affinities and RelationEdge envelope before import. | Preflight is not an actual historic save restore or cross-key atomic hydration proof. |
| `stores/useCharacterStore.ts` / `stores/useRelationStore.ts` | Character ECS and RelationEdge data hydrate from independent persistence keys. | Source does not establish a single atomic cross-key rehydration transaction. |

## Relationship mutations and lifecycle

| Operation | Source path | Current evidence and limitation |
|---|---|---|
| Create/mark met | `authoritativeRelationshipService.ts:syncRelationshipPair/markCharactersAsMet` | Writes the existing Character-side relationship/affinity rows and RelationEdge projection. `met` and zero-valued row presence retain separate meanings. |
| Remove pair | `authoritativeRelationshipService.ts:removeAffinityPair` | `relationship.remove` updates both Character rows and the edge. The generic event does not contain a durable per-edge before/after image or tombstone. |
| Rename | `actionHandler.ts:renameCharacter` + `relationshipProjection.ts:renameRelationEdgeEndpoints` | CharacterId remains stable; display-name key is rebuilt; directed values are swapped when the endpoint key order changes; relation reconciliation follows. The journal does not retain a full alias/tombstone history for each edge. |
| Protagonist-exclusive cleanup | `characterPolicyService.ts:setCharacterProtagonistExclusive` | A scoped `character.update` side effect removes the deliberately disallowed female-NPC to non-protagonist-male relationship rows/edges. It is not a universal relation-removal rule. |
| Permanent NPC purge | `characterLifecycle.ts:purgeCharacterCompletely` | `character.purge` parent transaction snapshots stores, invokes nested relation removals, scrubs references and removes the entity; failure invokes rollback/recovery. Death is not purge. Per-edge deletion tombstones are not established. |
| World reset / start initialization | `actionHandler.ts:restartGame/startGame` and `useWorldStore` reset path | World reset and world initialization clear related stores under lifecycle transaction boundaries. No stable WorldId/resetEpoch allocation contract was established by this source review. |
| Reconciliation | `authoritativeRelationshipService.ts:synchronizeRelationEdgesFromCharacters` | Builds projections from Character-side rows and prunes orphan edge keys using active display names. Projection pruning is not a historical relation-ended event. |

## Transaction and event boundary

- Nested authoritative mutations join the parent turn transaction; the parent owns the cross-store snapshot.
- Commit order includes store flush, Journal flush, snapshot/transaction status updates, and Journal committed marking.
- Rollback restores the snapshot and records rolled-back status.
- This is a cross-store transaction/recovery boundary, not an independently persisted per-edge Readback receipt.
- DomainEventJournal is bounded to 20,000 events. Command summaries may omit entire Character payload fields and do not uniformly encode per-edge before/after state or delete tombstones.
- An absent event, an absent field in a compact summary, or an absent row in a supplied snapshot cannot prove that a relation never existed.
- On unresolved commit/readback, preserve `OUTCOME_UNKNOWN`; investigate using the original idempotency context rather than blindly retrying or claiming commit.

## Reader surface coverage

The current production read surface is not a single uniform edge lookup:

- `getRelationTypes` reads `Character.relationships`.
- Marriage exclusivity reads both `Character.relationships` and `RelationEdge.tags`; preserve male multi-wife and female single-husband rules.
- Ability teaching reads partner-type `Edge.tags` and a directed teacher→recipient affinity threshold.
- Character and Social Graph panels use `met` edge data with Character-side affinity fallbacks; incoming/outgoing direction and zero-row presence remain relevant. Character editing can retain blank relationship draft rows; adding the blank row is a Character-side manual edit, while actual text edit/delete calls the existing relationship sync service.
- Quick gift requires `met=true` plus both Character-side link rows; the transaction rechecks both sides. Goodwill is a separate item-transaction side effect that changes the recipient→sender direction value and recipient Character affinity. It does not synthesize first acquaintance or a relationship label.
- Story/Interaction/Erotic apply mode-specific deltas to the shared directed affinity value; passive drift also uses Character affinity records.
- GameScreen ranking has a direct protagonist Character-affinity reader.
- AI prompts consume relationship data as context/candidates. For ordinary narrative updates, the Erotic/Interaction merge explicitly skips `affinities` and `relationships`; Story/Cruise use the narrow `ActionProposal` profile allowlist (`description`, `personalityTraitsText`, `motivation`). The separate AI profile refresh also writes only description/personality/preferences text. These protections are path-scoped and do not generalize to adjudication, simulation, character forging, or full-object upsert paths. AI output is not committed world fact.
- `normalizeAffinityRecords` intentionally retains its existing compatibility rule: duplicate rows for a target are collapsed by last input row, preserving the historical projected value. This must not be generalized to conflicts between separate persistent sources.
- `relationshipProjection` uses `localeCompare` for pair sorting, while current Store key and rename code use default string sort. Certain Unicode/case names can order differently. No production comparator/key change is authorized in this round.
- `services/relationshipSync.ts` and `useRelationStore.migrateFromCharacters` remain present but no production caller/import was found in this source tree. They are not deleted or reconnected.

## Protected gameplay contract

No Story / Interaction / Cruise dispatch, affinity formula, passive drift, first-acquaintance rule, marriage/multipouse rule, protagonist-exclusive rule, quick-gift eligibility/goodwill, character death/purge behavior, inheritance, protagonist new-round, world reset/time continuation, rename, Faction economics/payroll, item ownership/transfer, combat, AI prompt, or adult-content rule was changed.
