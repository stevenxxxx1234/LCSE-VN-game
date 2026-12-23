# Relationship Endpoint Normalization Compatibility — V20.61.7

**Status: design and synthetic candidate only; production key and save schema unchanged.**

## 1. Existing comparators

| Location | Existing behavior | Compatibility meaning |
|---|---|---|
| `stores/useRelationStore.ts:edgeId` | `[a,b].sort().join('::')` | JavaScript default string sort (UTF-16 code-unit ordering) creates legacy pair key. |
| `domain/relationshipProjection.ts:buildRelationshipPairProjections` | `[left,right].sort((x,y)=>x.localeCompare(y))` | Locale-aware ordering when assembling projected display-name pair. |
| `domain/relationshipProjection.ts:renameRelationEdgeEndpoints` | Renamed endpoints use default `.sort()`; directions swap when the sorted first endpoint changes | It re-keys current pair edges and preserves directed values relative to the name endpoints. Collision/self-edge rejects. |
| `domain/persistentGraphPreflight.ts:normalizeRelationEdges` | Compares `a > b`; swaps endpoints and `aToB/bToA` together; delimiter `::` is rejected | The accepted SaveBundle/snapshot normalizer follows code-unit comparison and keeps directional values attached to the normalized endpoints. |
| `stores/useRelationStore.ts:migrateRelationState` | Strips legacy affinity-track metadata and copies edge entries; does not re-run the full persistent graph preflight normalizer | Direct Zustand relation-store hydration is a separate compatibility boundary from SaveBundle preflight. |

The source confirms the comparator implementations differ. It does **not** prove that current user gameplay is already directionally corrupted: current projection synchronization calls `setAffinity` with explicit from/to names. Therefore V20.61.7 records a compatibility hazard and does not claim a discovered production direction bug.

## 2. Display-name rules

`domain/characterIdentityRules.ts` normalizes names for collision checks using NFKC, trim, collapse whitespace and lowercase. New/renamed names are limited to 64 characters, reject `::`, and are unique across extant identities including deceased characters. `findLegacyDuplicateCharacterNames` can identify normalized duplicate groups.

`persistentGraphPreflight.normalizeRelationEdges` separately rejects `::` and enforces bounded endpoint text. The ECS restore path is not treated as proof that every historical payload passed the same name-uniqueness API; real legacy save fixtures are not available.

## 3. Candidate stable-ID direction mapper

`mapLegacyDirectedAffinityByCharacterId` in the new read-only proposal module:

1. requires two distinct non-empty endpoint names;
2. rejects the reserved `::` delimiter;
3. validates finite directed values within `[-100,100]`;
4. requires each exact legacy display name to resolve to exactly one CharacterId in the supplied snapshot;
5. fails `UNKNOWN` on missing endpoint evidence and `CONFLICT` on ambiguous/same identity;
6. orders the resolved stable CharacterIds using deterministic code-unit comparison and moves the directional values with their actual endpoint identities;
7. returns `worldScope: NOT_RESOLVED`, `relationIdMintAllowed: false` and `productionWriteAllowed: false`.

The mapper intentionally does not NFKC-normalize endpoint names during resolution. A candidate mapping should not silently merge distinct legacy spellings; normalization collisions require explicit identity evidence. This helper does not produce PairId/RelationId or any persisted mutation.

## 4. Unresolved namespace

A future stable pair identity may need `WorldId + ResetEpoch + unordered pair of CharacterIds`, but current runtime evidence does not establish an authoritative WorldId/reset generation contract. `restartGame()` is the concrete `world.reset` flow and clears relation/character/world state; an independent protagonist new-round caller was not found. These must not be conflated.

## 5. Migration gates

Before changing endpoint keys or comparators:

- obtain and hash real redacted legacy saves, recording game/schema version and redaction process;
- inventory direct Zustand hydration and SaveBundle import separately;
- run differential tests over actual legacy keys, names, duplicate normalized identities, delimiter cases and Unicode/case collation;
- prove direction remapping by stable CharacterId for every accepted pair;
- define world reset/new-round namespace and historical retention;
- include rollback, idempotency, readback and duplicate-key collision rejection.

Until those gates pass, keep current endpoint key, default sort, localeCompare projection behavior, and save schema unchanged.
