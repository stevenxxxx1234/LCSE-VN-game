# R1 selective candidate patchset — 2026-12-23

## GitHub artifact

- Branch: work/pre-v20.72.0-preparatory-r1
- Patch asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate.patch.gz
- Patch commit: 124b6d5e831cc921284911842fd68b1dfba70e55835ab9021cc66057ed0470d4
- Git blob SHA: 67060a6790b6ee93e2ee86d9f5088817cfbaa9cf4db3d3841fcb9ef0ee4ccbb9
- Raw patch SHA-256: d283f209115db430110c706de09ef647c46d7b30080021b6f094ce34d07b1619
- Gzip SHA-256: 880ec272fc33c628fc087b0560d3ac0a586b253a66bf9b7ddf582463c520417e
- Raw size: 48,492 bytes; compressed size: 13,967 bytes.
- Base archive: VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip
- Base archive SHA-256: ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31

## What is included

1. **NPC insight root fix (selective R2 port)**
   - One equality function is used for candidate de-duplication and final write guards.
   - Auxiliary methods are compared by effect kind; legacy missing effect kind maps to amplification.
   - Killing methods are compared by damage mode and normalized elemental affinity.
   - Generated names use a deterministic unused ordinal when a same-name method already exists; explicit user names are preserved.
   - Player insight now verifies authoritative Store readback before returning success.
   - Female dual auxiliary/secret descriptions state female-NPC-only restrictions.
2. **Faction course re-study root fix**
   - Completed course offer IDs are stored separately on the enrollment record, so forgetting the learned ability does not erase course history.
   - A previously completed exact offer may be studied again after the ability is forgotten without consuming annual tier quota a second time.
   - Shared ability-learning eligibility is checked before the time-advancing transaction and immediately before the authoritative write.
   - Secret-art faction courses receive the deterministic technique effect profile.
   - World-content sanitization is tested to preserve the completed course history field.
3. **Dual-scene scope isolation**
   - Dual-cultivation bonus is removed from the general additive passive-runtime key set.
   - A bounded scene-only resolver accepts only female-NPC-eligible dual auxiliary/secret-art records, validates effect-profile version/category/gender marker, and caps per-technique and combined values.
   - Dual profiles reject unrelated solo growth, lifespan, combat, defense, mobility and other non-scene effects.
   - No dual-mode dispatcher, scene shortcut, interaction panel, relationship store, character identity, or scene settlement was rewritten.
   - Important remaining gap: the resolver has no verified production settlement caller yet. It is a validated building block, not a completed dual-cultivation settlement. Female dual main-heart authoring is deliberately not enabled by this partial patch; its full book/insight/learning/practice gates must be implemented together.
4. **Global content-policy closure**
   - Adds missing global hard-ban terms for 阴阳, 夺舍, 灵魂, 炼尸, 养蛊, food/cooking/chef/hunger/eating/thirst/fatigue, heavy/repulsive/curiosity content, human transformation/sex change, and the deprecated road term.
   - The prompt explicitly preserves the allowed non-animal soda/alcohol/fruit as ordinary items with no numerical effects.
   - Visible CharacterScreen copy changes only the old road label to 街道; no UI flow was changed.
5. **Baseline test fixture correction**
   - V213 taxonomy expectations are updated to match categories already present in R1 source, including 元素能量防御 and the complete secret-art subcategory list. Production catalog behavior is not changed.

## Applying to the exact R1 archive

1. Extract the exact R1 archive and verify its SHA-256 against the value above.
2. Download the patch asset from this GitHub branch.
3. Decompress the gzip file to a UTF-8 .patch file.
4. From the extracted R1 root, run:
   - git apply --check R1-PRE-V20.72-Selective-Candidate.patch
   - git apply R1-PRE-V20.72-Selective-Candidate.patch

Python decompression example on Windows or Linux:
python -c "import gzip; open('R1-PRE-V20.72-Selective-Candidate.patch','wb').write(gzip.open('R1-PRE-V20.72-Selective-Candidate.patch.gz','rb').read())"

The patch is intentionally based on the exact R1 archive, not R2/R3. Do not apply it to R2 or R3. The patch is stored as a compressed GitHub artifact because the repository currently has no imported source tree.

## Verification on two clean R1 extractions

- All four patch components passed patch --dry-run against a clean R1 extraction.
- The patchset was applied to a second clean R1 extraction.
- 17 focused scripts passed: V213, V235, V236, V238, V239 dual-mode preservation, V335–V342, V360, V371, V384, V385.
- 14 protected regression scripts passed: V239 UI regressions, V232 character policy, V247 world policy, V254 identity contract, V254 identity drift audit, V363 startup recovery, V364 startup single-flight, V367 character Store round-trip, V369 save backward compatibility, V370 archive startup snapshot, V372 archive transaction integration, V381 startup authority isolation, V382 legacy IDB archive compatibility, V383 persistent storage legacy object runtime.
- Six changed TypeScript modules passed TypeScript transpile/syntax diagnostics. Domain test scripts also type-compiled their declared dependency sets.
- The V372 script first reported missing local TypeScript package; after linking the already-installed global TypeScript package into the isolated test worktree (environment-only, not a source change), it passed.
- The candidate's 31 focused/protected test scripts passed. This is not the full 188-script npm test aggregate.
- Full npm typecheck remains blocked by missing vite/client types; production build remains blocked because Vite is not installed. Dependency install timed out. No browser UI, IndexedDB browser, Windows package/startup, or long-horizon runtime verification is claimed.

## Release status

**CANDIDATE PATCHSET ONLY — NOT RELEASE_ACCEPTED.**

PRE-01 through PRE-12 remain open. The patch does not complete PRE-01 taxonomy/templates, PRE-02 potential/runtime/mastery migration, PRE-03 unified technique library, or PRE-04 dual-scene transaction settlement. The GitHub repository still needs the complete R1 source-tree import before it can be treated as a buildable source repository.
