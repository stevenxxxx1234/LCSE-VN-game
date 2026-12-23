# V20.47.0 Optimization Roadmap

## Completed in this patch
- Correct female comparison-marker scope without relaxing actual metaphor bans.
- Align provider-side female-label detection with canonical gender variants.
- Make confirmed-template validation fail early and before any world-state mutation or expensive AI work.
- Add explicit restore action for saved initial-world and character templates.
- Preserve all existing world initialization, character stats, relationship, inventory, and dynamic-world logic.

## Not changed / not claimed complete
- No rewrite of the AI provider architecture or game initialization transaction.
- No new world-generation schema or new game numeric rules.
- No claim of live provider output success rate or real Windows end-to-end certification; those require the user's configured AI service and a Windows/browser runtime.
