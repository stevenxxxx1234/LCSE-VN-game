# PRE-STAGE/BROWSER-02 — Real Chromium SaveBundle export/import round-trip

## Why this unit exists

The PRE-stage release gates require real-browser verification of standalone SaveBundle export and import, including the complete append-only StoryArchive payload. B01 verifies interrupted TurnTransaction recovery against real IndexedDB; this is the distinct file round-trip boundary and reuses the same Chromium workflow rather than creating another browser infrastructure project.

## Scope

- Boots the actual React/Vite application with real Chromium and the production IndexedDB database.
- Calls the production `exportFullSave` path and captures its real browser download.
- Validates the downloaded current-format SaveBundle with the production `validateSaveBundle` implementation and confirms standalone export embeds the immutable StoryArchive payload.
- Mutates and flushes a deliberately different GameStore world time to IndexedDB.
- Imports the downloaded bytes as a browser `File` through production `importFullSave`, exercising SaveBundle validation, pre-import backup, atomic key replacement and archive hydration.
- Reloads the browser and verifies GameStore time and StoryArchive cursor return to the exported values.

## Architectural boundaries preserved

- Reuses the existing SaveBundle contract, IndexedDB adapter, atomic save-replacement transaction, persistent-storage service and StoryArchive repository.
- Does not add a parallel import/export implementation or modify gameplay, dual-mode, identity, relationship or content-policy rules.
- The test verifies current-format browser export/import; legacy migration, corrupt-file fail-closed behavior and all Windows/browser-provider combinations remain separately tracked where applicable.

## Reproduction

On Ubuntu 24.04 with the pinned Playwright 1.55.0 runtime:

```sh
npm install --no-audit --no-fund --package-lock=false
npm install --no-save --no-audit --no-fund playwright@1.55.0
npx playwright install --with-deps chromium
node tests/browser/prestage-save-bundle-roundtrip.mjs
```

## Status

**IMPLEMENTED / CI_PENDING** — requires the combined dedicated Chromium workflow to pass on this work branch and after integration into the active engineering branch.
