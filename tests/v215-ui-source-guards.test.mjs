import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
const stateInit = source.indexOf('const [newFaction, setNewFaction] = useState');
const firstStateRead = source.indexOf('newFaction.organizationType');
assert.ok(stateInit >= 0 && firstStateRead > stateInit, 'FactionScreen must initialize newFaction before reading it (prevents TDZ crash)');
assert.ok(!/const availableHeadquarters\s*=\s*newFaction\.organizationType[\s\S]{0,120}const \[newFaction,/.test(source),
  'availableHeadquarters must not read newFaction before its state hook');
console.log('V20.15 UI source initialization guards passed');
