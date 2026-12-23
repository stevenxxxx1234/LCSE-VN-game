# NEXT ROUND PLAN — V20.68.3

## Sole baseline

`VN-Simulator-V20.68.2-Authoritative-Ability-Combat-Candidate.zip`

## Roadmap position

Continue V20.68 deterministic human-vs-human combat. Do not advance to V20.69 until the complete V20.68 acceptance matrix is implemented and verified.

## Mandatory pre-edit gate

1. Re-extract V20.68.2 and verify its archive hash/CRC; re-run V316–V318 plus all 30 protected-path comparisons.
2. Review the exact CharacterScreen combat panel and every `executeCombatRound` caller before UI edits. Preserve the current no-ability physical action, target selection, defender action, round order and story presentation.
3. Trace skill slot UI, actor-owned learned abilities, `combatResources`, session replay and Store normalization. Establish old-save fixtures before any persistent field is added.
4. Add service-level tests for wrong owner/unlearned ID, invalid/duplicate slot, unmet prerequisite, insufficient energy, cooldown, stale attacker/defender version, same command replay, conflicting ability replay, opening stun/defeat and rollback/readback failure.

## Work packages

### P0 — Connect the authoritative ability command to the existing combat UI

- Add a selection affordance for already learned and valid combat abilities only; no new world/mode dispatch.
- Pass stable `attackerId`, `defenderId`, selected `abilityId`, defender action and stable `commandId` to `executeCombatRound`.
- Keep the current basic physical action available and unchanged when no ability is selected.
- UI may display returned results only; it cannot calculate or author damage/outcome.
- Add UI source guards and browser interaction tests if runtime dependencies are available.

### P1 — Complete battle lifecycle contracts before persistence

- Specify terminal session states for escape, mutual defeat/draw, victory and rewards.
- Keep combat outcome deterministic and AI-independent.
- Add golden fixtures, transaction rollback and idempotent reward replay tests before implementation.

### P1 — Formalize combat modes and progression without conflation

- Define sparring vs lethal combat as explicit domain state, never infer from relationship labels or story text.
- Define the separate 12-tier battle-skill growth scale and five mastery realms; do not reuse cultivation EP, ability tier, quality tier or proficiency as substitutes.
- Separate sparring and lethal growth coefficients; anti-farming and mutual growth rules require deterministic tests.
- Do not add persistent fields until old-save migration, idempotency and rollback fixtures exist.

### P2 — Versioned channel/effect policies

- Add elemental resistance/counter behavior only through an explicit versioned RulePack with fixtures; no universal hard-coded elemental cycle.
- Define utility effect contracts (movement, healing, shield, control, cleanse, duration/stacking) before enabling them.
- Preserve V20.66 coefficients unless a separately approved balance change is specified.

## Explicit non-goals

- No monster/animal combat.
- No changes to dual-mode dispatch, relationship authority, story/adjudication, actionHandler, payroll, NPC scheduler, item lifecycle or unrelated save data.
- No AI-authored authoritative damage or outcome.
