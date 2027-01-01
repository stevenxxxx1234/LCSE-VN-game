# PRE-FIX-U07 / V581 — One subordinate organization category without legacy identity loss

- Owner: U07 / PRE-R11; extends V567, no duplicate organization model.
- The editor previously rendered two identical “下属公司 / 机构 / 势力” options backed by separate `branch` and `subsidiary` values. That was still two player-facing choices despite matching labels.
- The editor now renders one `subordinate` presentation option. Existing persisted `branch` and `subsidiary` values both project to that single choice. Selecting the unified option for a new/change operation uses the existing general `subsidiary` model; legacy `branch` records remain `branch` until the player explicitly changes the selection.
- Existing semantics remain intact: legacy branches still require explicit parent operational control and cannot issue equity; subsidiaries retain their separate control/equity configuration. No automatic control or equity inference was added.
- Reworded remaining faction editor/overview labels to “上位势力/总势力”, and the faction screen association label to “所属上位协会/总势力”. Root/removal guidance no longer uses parent/child wording.
- Expanded V567 regression to assert exactly one subordinate option, legacy value projection, canonical new selection and updated cross-panel terminology.
- This closes the duplicate option in the organization editor only. PRE72-016 remains PARTIAL pending a whole-game sweep of AI prompts, exports and other player-facing surfaces.
