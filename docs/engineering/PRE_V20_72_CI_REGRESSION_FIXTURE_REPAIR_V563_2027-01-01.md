# PRE-V20.72 CI regression fixture repair — V563

- Production code unchanged.
- Observed failing test: tests/v217-mode-dialog.test.mjs expected every erotic shortcut to open the generic instruction dialog.
- The product now intentionally routes the 双修 shortcut to the dedicated DualCultivationSceneDialog, where participants, per-participant technique choices and scene configuration are explicitly reviewed before execution. Other erotic shortcuts continue to open InteractionInstructionDialog.
- Updated the assertion to encode this distinction and to require the dedicated scene dialog to remain a separate explicit confirmation surface.
- No shortcut now dispatches an erotic action immediately; no game-mode, character or relationship partition was introduced.