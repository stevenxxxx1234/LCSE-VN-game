let ts;
try { ts = require('typescript'); }
catch {
  // The source audit can also run in the isolated build container where tsc is globally installed.
  try { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js'); }
  catch { throw new Error('TypeScript is required for the async-context source audit. Run npm install first.'); }
}
const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..');
const files = ts.sys.readDirectory(root, ['.ts','.tsx'], ['node_modules','.test-build','dist'], ['**/*']);
const violations = [];
const asyncWriteMethods = new Set(['_internal_setCountries', '_internal_setCultivationSystemMap', '_internal_applyWorldUpdate',
  '_internal_addWorldEvents', 'addRumorEvent', 'removeWorldEvent', 'confirmWorldEvent', 'addManualWorldEvent',
  'confirmAllRumors', '_internal_renameItem', '_internal_removeItem', 'pickupItems', 'reset']);
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
      && node.name.text === 'mutate' && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      const mutationFunction = node.initializer;
      const mutationIsAsync = mutationFunction.modifiers?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword) === true;
      function inspectMutationCall(callNode) {
        if (ts.isCallExpression(callNode) && ts.isPropertyAccessExpression(callNode.expression)
          && asyncWriteMethods.has(callNode.expression.name.text)) {
          // GameCommandExecutor.executeAsync is the authoritative async mutation path.
          // It awaits the handler before advancing worldVersion and journaling commit.
          // Async store writes are therefore valid only when the mutate callback awaits
          // or directly returns their promise; a synchronous callback cannot safely do so.
          let cursor = callNode;
          let awaitedOrReturned = false;
          while (cursor && cursor !== mutationFunction.body) {
            if (ts.isAwaitExpression(cursor.parent) || ts.isReturnStatement(cursor.parent)) {
              awaitedOrReturned = true;
              break;
            }
            cursor = cursor.parent;
          }
          if (!mutationIsAsync || !awaitedOrReturned) {
            const { line, character } = source.getLineAndCharacterOfPosition(callNode.getStart(source));
            violations.push(`${path.relative(root,file)}:${line+1}:${character+1}: async Store write ${callNode.expression.name.text} must be awaited/returned by an async mutate handler`);
          }
        }
        ts.forEachChild(callNode, inspectMutationCall);
      }
      inspectMutationCall(mutationFunction.body);
    }
    if (ts.isAwaitExpression(node)) {
      let fn = node.parent;
      while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
      if (fn && !fn.modifiers?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword)) {
        const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
        violations.push(`${path.relative(root,file)}:${line+1}:${character+1}: await outside async function`);
      }
      if (!fn && !/\.m?[jt]sx?$/.test(file)) {
        const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
        violations.push(`${path.relative(root,file)}:${line+1}:${character+1}: top-level await in non-module source`);
      }
    }
    if (ts.isForOfStatement(node) && node.awaitModifier) {
      let fn = node.parent;
      while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
      if (fn && !fn.modifiers?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword)) {
        const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
        violations.push(`${path.relative(root,file)}:${line+1}:${character+1}: for-await outside async function`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
console.log(`Scanned ${files.length} TS/TSX files; ${violations.length} async-context violations.`);
if (violations.length) { console.error(violations.join('\n')); process.exit(1); }
