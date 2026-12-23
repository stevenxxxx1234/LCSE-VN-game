# Relationship Type Predicate Inventory — V20.61.7

**Purpose:** record current string predicates and distinguish domain rules from template/AI heuristics. This is an evidence inventory, not a new enum, registry or policy change.

## 1. Current domain predicates

| ID | Source / predicate | Current effect | Normalization and boundary |
|---|---|---|---|
| Marriage | `domain/relationshipBonusRules.ts`: `/夫妻|配偶|妻子|丈夫|婚姻|结婚|正妻|夫君/u` | Determines marriage category, and `getMarriageExclusivityError` checks opposite-sex eligibility plus the existing female-one-male-spouse constraint | `isMarriageRelationshipType` uses `String(value || '').normalize('NFKC').trim()`; substring match. Male characters may have multiple wives; each female character may have one male spouse. Same pair may reaffirm/update. |
| Romantic / sexual initial bonus | `/男女朋友|男朋友|女朋友|情侣|恋人|情人|情爱关系|恋爱关系|性伴侣|性爱关系|性关系|床伴|炮友|性奴/u` | Initial relationship affinity category bonus `+10` | NFKC + trim, non-empty labels joined before substring test. Does not establish romantic uniqueness or time validity. |
| Kinship initial bonus | `/亲属|亲戚|家属|家人|亲人|母亲|母子|母女|母|父亲|父子|父女|父|儿子|女儿|子女|兄弟|姐妹|哥哥|姐姐|弟弟|妹妹|兄|弟|姐|妹|叔叔|伯伯|舅舅|姑姑|姨妈|侄子|侄女|外甥|外甥女|养父|养母|养子|养女|继父|继母|继子|继女/u` | Initial affinity category bonus `+10` | NFKC + trim and substring matching. Not a kinship graph validator; no generation, direction, marriage prohibition or kinship lifecycle is inferred. |
| Ability teaching partner gate | `services/abilityService.ts:teachAbility`: `/夫妻|配偶|伴侣|情人|男友|女友/u` over `RelationEdge.tags` | A partner tag bypasses the affinity threshold; otherwise teacher→recipient directed affinity must be `>=60`; condition is rechecked inside the transaction | Raw tag string is tested directly; no NFKC normalization at this call site. Does not treat `met`, friendship or kinship as substitute. Does not award affinity. |
| Friendship label | `CharacterScreen` + `authoritativeRelationshipService` | Any non-empty raw label can be stored and displayed; “朋友” receives ordinary social label behavior and no initial category bonus | No dedicated FRIENDSHIP enum, friend exclusivity predicate, cardinality rule or dedicated lifecycle rule was found in the audited domain readers. Absence of a predicate does not mean players cannot author friendship labels. |

## 2. Content-generation heuristics (not domain truth)

| ID | Source | Observed behavior | Boundary |
|---|---|---|---|
| Template relation text | `services/templateApplier.ts:isProtagonistRelationText` | Keyword exclusion for NPC-NPC / organization descriptions (e.g. kinship pair, member, disciple, elder, colleague) unless protagonist-related terms match; otherwise returns true for protagonist-related terms or short text `length <= 12` | A template-import heuristic deciding whether text is a protagonist relation candidate. It is not a live marriage/kinship/friendship validator and does not prove a world relation has committed. |
| AI free-string schema | `services/geminiProvider.ts`, `services/openAICompatibleProvider.ts` | Character `relationships[].type` is a string with examples such as `夫妻`, `情人`, `养母`; no closed enum is specified | AI output is candidate payload only. It cannot authorize a relation or bypass policy, command, transaction, validation or Readback. |

## 3. Related rules that must remain separate

- `authoritativeRelationshipService.normalizedTypes`: string conversion, trim, empty filtering, exact-string Set deduplication, maximum 32 labels. This is storage-input normalization, not semantic canonicalization.
- `getInitialAffinityBonusFromRelationTypes`: priority is marriage `+20`, romantic/sexual `+10`, kinship `+10`, default `0`; no summation across categories.
- `getMarriageExclusivityError`: checks the proposed pair and scans other male characters for an existing marriage to the female character through either Character rows or Edge tags. It is a specific intentional polygynous rule, not generic relation uniqueness.
- `assertCharacterRelationshipProjectionAllowed` and `characterPolicyService`: protagonist-exclusive rules block/clear prohibited links within the existing protected female NPC / non-protagonist male NPC scope. This must not be replaced by generic relation-type uniqueness.
- `removeAffinityPair` removes the pair affinity relationship rows and the entire pair edge, not one typed label. This is a current pair operation, not a per-type deletion API.
- A blank Character UI row `{with, type:''}` is an editing draft; it is not a confirmed relation type.
- `genderUtils`/gender markers include kinship and partner words for sex inference, but those lexical markers are not relation lifecycle or relation cardinality predicates.

## 4. Protected semantic policy

No free-string labels are being converted to a closed enum in V20.61.7. Existing gender-specific marriage, romantic/kinship initial bonus priority, ability teaching threshold, protagonist-exclusive behavior, shared affinity and dual-mode dispatch remain unchanged. AI/template heuristics remain distinct from domain rule adjudication.
