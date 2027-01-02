import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const require = createRequire(import.meta.url);
const ts = require('typescript');

function transpileModuleText(source, filename, moduleKind = ts.ModuleKind.None) {
  const output = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: moduleKind, strict: false },
  });
  assert.equal(output.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error).length || 0, 0,
    `${filename} must transpile without syntax diagnostics`);
  return output.outputText;
}

function loadInitialPayloadHelper() {
  const source = fs.readFileSync(path.join(root, 'domain/initialGamePayload.ts'), 'utf8');
  const js = transpileModuleText(source, 'initialGamePayload.ts', ts.ModuleKind.CommonJS);
  const exports = {};
  new Function('exports', js)(exports);
  return exports.createInitialGamePayload;
}

function extractClassMethod(file, className, methodName) {
  const source = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let methodText = null;
  function visit(node) {
    if (ts.isClassDeclaration(node) && node.name?.text === className) {
      const method = node.members.find(member => ts.isMethodDeclaration(member) && member.name?.getText(sf) === methodName);
      if (method) methodText = method.getText(sf);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  assert.ok(methodText, `${className}.${methodName} must exist in ${file}`);
  return transpileModuleText(`class ProviderHarness { ${methodText} }`, `${className}.${methodName}.ts`);
}

async function exerciseProviderInitialMethod({ file, className, stubMethod, fixture, expectedGrounding }) {
  const js = extractClassMethod(file, className, 'generateInitialGameData');
  class AIError extends Error {}
  const ProviderHarness = new Function(
    'createInitialGamePayload', 'storyInteractionRules', 'AIError', 'getSystemPromptForGameData',
    `${js}\nreturn ProviderHarness;`,
  )(loadInitialPayloadHelper(), 'BASE STORY RULES', AIError, () => 'BASE SYSTEM PROMPT');
  const provider = new ProviderHarness();
  provider[stubMethod] = async () => fixture;
  const result = await provider.generateInitialGameData('主角设定', '世界设定', '剧情要求', false, false);
  assert.equal(result.protagonist.name, '新主角');
  assert.equal(result.protagonist.preventDeath, true);
  assert.equal(result.protagonist.protagonistExclusive, false);
  // Provider-controlled follow state is stripped, then the game owns an explicit false value.
  assert.equal(Object.hasOwn(result.protagonist, 'isFollowed'), true);
  assert.equal(result.protagonist.isFollowed, false);
  assert.equal(result.storySegment.story, '开局首幕');
  if (expectedGrounding) assert.deepEqual(result.storySegment.groundingChunks, ['grounding-fixture']);
  else assert.equal(Object.hasOwn(result.storySegment, 'groundingChunks'), false);
}

const protagonist = {
  name: '新主角', gender: '男性', preventDeath: true, protagonistExclusive: false,
  lifeSupportHistory: ['测试保留'], lifespanBonusDays: 30, isFollowed: true,
  combatStats: { cultivationLevel: { name: '凡人', tier: 0, subTier: 0 } },
};
const gameData = { storySegment: { story: '开局首幕', choices: ['继续'] }, protagonist };

await exerciseProviderInitialMethod({
  file: path.join(root, 'services/geminiProvider.ts'), className: 'GeminiProvider',
  stubMethod: 'generateGameData', fixture: { gameData, groundingChunks: ['grounding-fixture'] }, expectedGrounding: true,
});
await exerciseProviderInitialMethod({
  file: path.join(root, 'services/openAICompatibleProvider.ts'), className: 'OpenAICompatibleProvider',
  stubMethod: 'makeRequest', fixture: gameData, expectedGrounding: false,
});

// Launcher isolation: preserve the original IndexedDB origin, but fail closed if its port is occupied.
const startBat = fs.readFileSync(path.join(root, 'start.bat'), 'utf8');
const startGameBat = fs.readFileSync(path.join(root, 'start-game.bat'), 'utf8');
const chineseLaunchers = ['启动游戏.bat', '安装并启动.bat'].filter(name => fs.existsSync(path.join(root, name)));
assert.match(startBat, /VN_PORT=5173/);
assert.match(startBat, /--port %VN_PORT% --strictPort/);
assert.match(startBat, /npm run dev/);
assert.match(startBat, /node -e .*net\.createServer/s);
assert.match(startBat, /localhost:%VN_PORT%/);
assert.ok(startBat.indexOf('s.listen(%VN_PORT%') < startBat.indexOf('start \"\" cmd /c'), 'port preflight must happen before browser launch');
assert.doesNotMatch(startBat, /5174|52042/);
assert.match(startGameBat, /call start\.bat/i);
for (const launcher of chineseLaunchers) {
  assert.match(fs.readFileSync(path.join(root, launcher), 'utf8'), /call start\.bat/i);
}
const viteConfig = fs.readFileSync(path.join(root, 'vite.config.ts'), 'utf8');
assert.match(viteConfig, /port: 5173/);
assert.match(viteConfig, /strictPort: true/);
assert.match(viteConfig, /host: true/);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.match(pkg.scripts.start, /5173.*strictPort/);
const releaseVersion = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
assert.equal(pkg.version, releaseVersion, 'package version must match the release VERSION file');
assert.ok(fs.readFileSync(path.join(root, 'domain/version.ts'), 'utf8').includes(`APP_VERSION = '${releaseVersion}'`));
assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /VN Simulator V20\.52\.0/);
assert.match(fs.readFileSync(path.join(root, 'index.tsx'), 'utf8'), /Runtime build \$\{APP_VERSION\}/);

// Keep the status projection detached and speech generation strictly post-commit.
const actionHandler = fs.readFileSync(path.join(root, 'services/actionHandler.ts'), 'utf8');
const playerAction = actionHandler.slice(actionHandler.indexOf('export async function processPlayerAction'), actionHandler.indexOf('export async function handleStoryCruiseAction'));
assert.ok(playerAction.indexOf('await commitTurnTransaction(transactionId!)') < playerAction.indexOf('schedulePostCommitEroticSpeech(narrativeOutcome)'));
assert.match(playerAction, /schedulePostCommitEroticStatusRefresh\(narrativeOutcome\.statusRefresh\)/);
assert.match(playerAction, /mayRollbackTransaction && !turnCommitted/);
assert.doesNotMatch(playerAction, /attachAudioToStorySegment/);
assert.doesNotMatch(playerAction, /await schedulePostCommitEroticStatusRefresh/);
assert.match(actionHandler, /async function waitForGameTurnIdle\(\)[\s\S]*?isTurnTransactionActive\(\) \|\| useGameStore\.getState\(\)\.isLoading/);
assert.match(actionHandler, /if \(!isLatestEroticScene\(segmentId\)\) return/);

// Full character purge must delete the status card and the ECS identity; queued
// refreshes must refuse to recreate a card for a missing identity.
const lifecycle = fs.readFileSync(path.join(root, 'services/characterLifecycle.ts'), 'utf8');
assert.match(lifecycle, /delete cards\[characterName\]/);
assert.match(lifecycle, /_internal_removeCharacter\(characterName, true\)/);
assert.match(actionHandler, /if \(!latestCharacter \|\| latestCharacter\.name !== target\.name \|\| !isFemaleSex\(latestCharacter\.gender\)\) return/);

console.log('V20.45.0 provider-method execution, launcher port isolation, post-commit TTS/status refresh, and full character-purge guards passed.');
