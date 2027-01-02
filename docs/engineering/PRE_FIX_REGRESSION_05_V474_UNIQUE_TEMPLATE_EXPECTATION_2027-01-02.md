# PRE-FIX-REGRESSION-05 — V474 stale unique-template clone expectation

- Date: 2027-01-02
- Parent: PRE-G15 candidate lifecycle / PRE72-011 profession AI completion
- Scope: test contract correction only; no production code changed.

## Reproduction

Expanded PRE-G15 preflight run `53274129988` passed V241, V247, V203, V394, V507, V510 and V555, then failed in `tests/v474-profession-ai-proposals.test.mjs:130`.

V474 still expected an AI proposal to clone a world-unique profession template and silently convert its uniqueness policy to repeatable. PRE-FIX-U05/V584 had intentionally tightened this behavior: non-repeatable templates require human review and cannot be AI-cloned, enforced by `PROFESSION_AI_UNIQUENESS_TEMPLATE_REQUIRES_HUMAN_REVIEW`. The dedicated V584 test already verifies this fail-closed behavior.

## Repair

- Replaced the obsolete V474 expectation with an explicit assertion that AI cloning of a world-unique template throws the V584 human-review error.
- Preserved repeatable-template AI proposal behavior, unique ability bindings, and the canonical uniqueness policy. No production profession rules, lifecycle, or activation code changed.
- The corrected V474 test remains part of fast Linux/Windows PRE-G15 preflight and full aggregate regression.

## Acceptance

- Test commit: `ff6221e49b6796fb4e41745628204033ae24c95cbe7d608d125f0b967bdedd66`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle preflight pending.

## Follow-up stale UI source guard

After the unique-template expectation was corrected, the next V474 run reached the panel source guards and failed because it still searched for the removed UI string `AI 生成职业提案（仅预览）`. The actual current panel presents `AI 职业定义提案生成`, per-item `AI 一键完善单个职业` controls, `仅预览`, and the explicit `尚未写入职业库` status.

- Updated the source guard to assert the current UI header, one-click preview control, preview-only label and no-write status.
- No production UI or proposal behavior changed.
- Follow-up test commit: `a6d637e96980acc5080128505220ff3ff2baf95e30a37a4b37fa885a796b18e7`.

