# PRE-04/V496-R1 — Versioned dual-cultivation scene rules and request contract

## Scope and status

This unit creates the deterministic calculation contract for PRE-04 and validates the structured request boundary. It does **not** yet connect the shortcut UI, narrative transaction, world-time tick, or character EP writes. Runtime settlement remains a separately tracked V496-R2 unit; no PRE-04 closure is claimed here.

## Authoritative inputs

- Protagonist, female participants, stable CharacterIds, owned ability records, effective technique runtime rank/proficiency, cultivation EP/tier, aptitude, and active main-heart method are resolved from current Character records.
- Charm is injected into this pure domain calculation from the existing `systemCalculator.calculateCharm` authority. A caller must not supply a UI-authored charm value.
- Selected abilities must be owned by their female Character, marked dual-cultivation, and have both `femaleOnly` and `femaleNpcOnly` set. The active female dual main-heart method is included automatically.
- Existing `resolveDualCultivationSceneBonusBps` supplies the scene-only ability contribution. Existing main-heart normal cultivation growth is resolved independently with `resolveTechniqueRuntimeBonuses`.

## V1 numeric calibration

The design source specifies the charm thresholds and multiplier bands, but it does not specify the male charm curve or a complete numeric base-EP/hour table. This unit therefore uses an explicit, versioned calibration rather than claiming the omitted numbers were prescribed:

- Female charm: 70/80/90/100/110 thresholds map to +20/+30/+40/+50/+70 percent.
- Male charm: 70/80/90/100 thresholds map to +20/+30/+40/+50 percent. The existing male charm authority caps male charm at 100; female-only 110+ attire values cannot apply to him.
- Scene base EP/hour is a frozen V1 table: Tier 1 = 0.01; Tier 2 = 0.04; Tier 3 = 0.2; Tier 4 = 1; Tier 5 = 5; Tier 6 = 25; Tier 7 = 125; Tier 8 = 625; Tier 9 = 3,125; Tier 10 = 15,625; Tier 11 = 78,125; Tier 12 = 390,625. These values were calibrated from the current EP tier intervals when V1 was defined, then pinned so later numeric-pack edits require a V2 ruleset rather than silently mutating V1.
- Existing aptitude multipliers are reused. Active main-heart normal cultivation bonus and dual-scene bonus remain separate multiplicative factors.
- Protagonist receives the average female participant charm band and the sum of the participating women’s dual bonuses (capped at 15000 BPS); each woman receives the protagonist’s charm band and her own dual bonus.
- Ordinary world-tick passive growth, progression coefficients, relationship data, and mode dispatch are not changed.

## Coverage

`tests/v496-dual-cultivation-scene-rules.test.mjs` checks charm bands, tier base-rate anchoring, aptitude and main-heart factor isolation, owned female-only dual techniques, automatic inclusion of the active dual main heart, protagonist/target gender boundaries, duration/EP arithmetic, structured-request target/duration matching, mode restriction, shortcut-source restriction, and unchanged ordinary erotic requests.

## V499 calculation correction

The dual-scene formula is a total target cultivation gain for the elapsed scene, not an extra gain stacked on top of ordinary Tick growth. The standard Tick already awards passive EP to the protagonist and selected women. V499 stores the exact one-hour ordinary passive baseline from the existing `calculatePassiveEpGains` calculator in the scene snapshot, then settles only `max(0, sceneTargetGain − ordinaryPassiveGainAlreadyBooked)`. The ordinary Tick itself remains unchanged. The V499 change is committed; fresh CI is pending.

## Follow-on unit

PRE-04/V496-R2 must resolve the validated plan from live Characters inside the accepted-scene post-commit internal checkpoint, run the existing world tick unchanged, then add the scene-only EP through the authoritative Character command/write path with stable per-segment idempotency and rollback/readback tests. V496-R3 adds the dedicated scene-selection panel while leaving all other erotic shortcuts untouched.
