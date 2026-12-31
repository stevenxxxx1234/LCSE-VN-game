# PRE-V20.72 CI regression fixture repair — V558

- Production code unchanged.
- Observed failing assertion: tests/v215-foundation.test.mjs profession qualification type check.
- The fixture used a secret_art ability with no subcategory, effect profile, template identity, mode or scope. The current learning validator correctly rejects incomplete technique metadata before evaluating profession qualifications, so the test never reached its intended SkillType assertion.
- Added a complete, valid secret-art amplification template projection to the fixture. The test can now distinguish a wrong profession SkillType (rejected) from the correct life-profession SkillType (accepted).
- No learning rules, profession qualification thresholds, technique templates or runtime behavior changed.