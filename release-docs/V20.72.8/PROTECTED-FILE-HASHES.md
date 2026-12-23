# V20.72.8 Protected File SHA-256

The following hashes were checked against the V20.72.7 baseline extraction and are byte-identical in V20.72.8.

| File | SHA-256 |
|---|---|
| `services/turnTransaction.ts` | `2a661950f68ef2cc6b4bd24c50b975b4092d69998096d6f92383cfc07c866625` |
| `services/persistentStorage.ts` | `7061dd5c715c5a9b717012973747ecce12efd36acf5ac20739fc8c8673b90509` |
| `services/saveManager.ts` | `fc68894111692e76ed7a2a9e67a96148d8ddd76c0946a5468283bae4b3e000af` |
| `services/authoritativeMutation.ts` | `b5ff5e7f4d07dd89e9fd4e3aa12363cea9512e59cca91565d7d65f03a62a50f1` |
| `services/dualModeValidator.ts` | `29a41f938a99acc2c18625ada25275bb52947b5a110be121b66940523f794806` |
| `domain/incrementalTextRepair.ts` | `c0646c6517204dae24397252740b3fac0f677996a22f5e39ec4f7d679105af50` |
| `domain/storyAudioProjection.ts` | `e18eec801fa2c91ca5dcdb4d47ed7477d0ccd5c3fa5855efd48816dfee56d852` |
| `types.ts` | `98efd7a82b6814f263fc015125ac02fe5e062385add9ccf05f88e3a327e3f6fd` |
| `stores/useSettingsStore.ts` | `f7458d6f5dfa78c50965eb103780283ee1bcd37e5ddf6f9c35bb8af784ea1067` |
| `components/SetupScreen.tsx` | `5a61c0f53111083481ccd6e3ffe2d2ccd2e9571f83e0137acc63c7bfe43db2f1` |

`components/SettingsModal.tsx` is intentionally modified only to clear stale speech-only feedback after the user saves updated AI/speech settings. `domain/version.ts` and `package.json` are intentionally versioned to 20.72.8. Save schema remains 28.
