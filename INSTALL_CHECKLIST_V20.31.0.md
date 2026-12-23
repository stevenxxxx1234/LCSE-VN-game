# Install and Acceptance Checklist — V20.31.0

1. Extract the source install ZIP.
2. Install Node.js 18+ LTS.
3. Open a terminal in `src` and install the package dependencies using the project's package manager.
4. Run `npm test`; the source release was validated with 33 passing test groups.
5. Run `npm run typecheck` and `npm run build` in an environment with all declared dependencies installed.
6. Start the app with the repository's dev/start command.
7. Browser acceptance still required: create a sect with multiple techniques and vocational courses; buy/read books from the library; save/reload; hire a character whose exact skill meets the opening; click a faction roster member and verify the correct CharacterId panel; verify owner/controller migration from an old save.
8. Keep a backup before importing old saves. Ambiguous legacy identities or library references intentionally stop rather than guess.

This is a Windows source install package, not a standalone EXE. Windows runtime and browser IndexedDB E2E have not been certified by the container run.
