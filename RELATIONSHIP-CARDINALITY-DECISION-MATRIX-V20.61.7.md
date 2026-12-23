# Relationship Cardinality Decision Matrix — V20.61.7

**Decision status: `CANDIDATE_NOT_APPROVED`**  
**Recommended architecture candidate: `PAIR_PLUS_TYPED_RELATIONS`**  
**Production writes / ID minting / save migration / authority switch: NOT AUTHORIZED**

## 1. Current runtime representation

`useRelationStore` stores one `RelationEdge` for an unordered pair of display names:

`{ id, a, b, tags[], aToB, bToA, met, sources[] }`

The key is `[a, b].sort().join('::')`. This is a pair aggregate, not one object per typed relation. It carries two independent directed affinity values and can carry multiple free-form tag strings. `Character.affinities` and `Character.relationships` remain separately stored on Character records.

## 2. Model comparison

| Model | What it represents | Strength against current behavior | Loss / incompatibility risk |
|---|---|---|---|
| PairAggregate only | One object per unordered stable Character pair; labels remain a set | Naturally holds both directed affinity values, acquaintance state and pair metadata; can exist without labels | Cannot give each typed relationship an independent identity, direction, lifecycle, validity interval, version or deletion tombstone. |
| TypedRelation only | One object per typed relationship fact; multiple facts may connect the same pair | Naturally represents relation type, endpoints, direction, status, validity, event source and version | An affinity-only or met-only pair can exist without any type label. Copying pair affinity/met/source onto every typed row duplicates facts and may cause unlabelled social links to disappear. |
| PairAggregate + TypedRelation | One pair aggregate references zero or more typed relation instances | Separates pair-scoped affinity/acquaintance from typed social facts and their independent lifecycle | Must resolve Character-side rows vs Edge tags, duplicate/type cardinality, direction, raw string semantics, world epoch and historical provenance before migration. |

## 3. Proposed candidate cardinality

- `PairAggregate`: candidate identity namespace `WorldId + ResetEpoch + unordered pair of stable CharacterIds`. `WorldId` and `ResetEpoch` are not confirmed by this round; the tuple is a design candidate, not an existing ID.
- Pair-scoped candidate facts: affinity from first stable ID to second, affinity from second to first, and `met`.
- `RelationEdge.sources`: preserve as legacy pair-level source annotations only until its meaning is specified. It is not `sourceEventId`, causation, correlation or full provenance.
- `TypedRelation`: candidate independent `RelationId`; stable source/target CharacterIds; explicit directed/undirected semantics; raw type string; version; status; validity; event/provenance fields when supported by actual evidence.
- One PairAggregate may reference `0..N` TypedRelation candidates.
- Current `tags[]` is a deduplicated pair-level set. It is a candidate input to typed-relation reconstruction, **not proof that one string equals one historical relation instance**. Duplicate count, episode count, direction and start/end times have already been lost or were never recorded.
- Do not make same-pair/same-rawType uniqueness assumptions until actual gameplay and historical data semantics are established.

## 4. Field mapping and non-loss conditions

| Current field | Current meaning | Candidate treatment | Required safeguard |
|---|---|---|---|
| `Character.affinities` + `aToB/bToA` | Two independent directed values shared by Story/Interaction/Erotic | PairAggregate | Never copy one pair's shared affinity to every typed relation. Map by stable endpoint IDs, not name-order slots. |
| `met` | Pair-level acquaintance marker | PairAggregate | Do not derive from tags, affinity > 0, or gift side effects. Preserve distinction from zero-valued affinity-row presence. |
| `sources[]` | Short pair-level source labels merged by the Store | Legacy source annotation | Never manufacture event IDs or per-relation provenance from these strings. |
| `tags[]` | Pair-level exact-string set; trimmed/filtered/deduped in formal relationship sync | TypedRelation candidate input only | No automatic one-tag/one-instance assumption; keep raw string; preserve unresolved multiplicity and provenance. |
| `Character.relationships[]` | Character-attached `{with,type}` rows; some paths mirror both sides | Source observation | Asymmetry may be a conflict, legacy shape or direction; do not mirror/delete/merge without evidence. |
| lifecycle / validity | Not present per tag on RelationEdge | Unresolved until typed facts are established | Never infer `validFrom`, `validTo`, `ended`, episode identity or tombstones from current active labels. |

## 5. Source-backed reader / writer considerations

- `getRelationTypes(from,to)` reads only `Character.relationships` for the requested source Character.
- Marriage exclusivity reads both Character relationship rows and `RelationEdge.tags`.
- Initial affinity category bonus uses free-string labels with priority: marriage `+20`; romantic/sexual `+10`; kinship `+10`; otherwise `0`. Categories do not sum.
- Ability teaching accepts spouse/partner substrings in `RelationEdge.tags`; otherwise it requires teacher→recipient directed affinity `>=60`, rechecked during commit.
- Quick gift requires `met === true` plus affinity-row presence on both Character records. The goodwill side effect changes recipient→sender affinity; it is not a relation-type write.
- Character UI permits a blank `{with,type:''}` draft row. A blank draft is not a confirmed TypedRelation.
- Social Graph displays pair/acquaintance/affinity data; it does not independently validate a typed relationship vocabulary.

## 6. Decision boundary

The two-layer candidate is the best fit to the observed pair-level and per-type responsibilities, but it is not approved for implementation. Production remains unchanged. No ID is generated; no RelationEdge is rewritten; no tags are normalized beyond existing behavior; no old save is migrated; no authority is switched.
