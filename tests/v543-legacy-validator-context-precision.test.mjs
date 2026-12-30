import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateAndSanitize } = require('../.test-build/services/validatorService.js');

function assertValid(text, label) {
  const result = validateAndSanitize(text);
  assert.equal(result.isValid, true, `${label}: ${JSON.stringify(result.errors)}`);
  assert.equal(result.sanitizedText, text, `${label}: valid text must remain byte-for-byte unchanged`);
}

function assertRejected(text, expectedHit, label) {
  const result = validateAndSanitize(text);
  assert.equal(result.isValid, false, `${label}: expected rejection`);
  assert.ok(result.errors.some(error => error.includes(expectedHit)), `${label}: missing ${expectedHit}; got ${JSON.stringify(result.errors)}`);
  assert.ok(!result.sanitizedText.includes(expectedHit), `${label}: rejected token must not remain in sanitized text`);
}

// Ordinary time language must not be rejected because the old regex treated
// the 天 character from the phrase 天使 as a global ban.
assertValid('主角与女性 NPC在静室中按既有心法完成一天的双修修炼，双方保持专注与协调。', 'ordinary one-day scene');
assertValid('如果她愿意，可以如实说明情况。例如，她会在如期完成后反馈。', 'non-comparative 如 uses');
assertValid('她似乎已经理解双方约定，双方的描述相似。', 'non-comparative 似 uses');
assertValid('她的眼神很明亮。', 'allowed 眼神 compound');

assertRejected('学院供奉天使。', '天使', 'non-human phrase remains prohibited');
assertRejected('沿着马路前进。', '马', 'animal character remains prohibited');
assertRejected('她的容貌如画。', '如', 'female comparison marker remains prohibited');
assertRejected('她的容貌像花一样。', '像', 'female object metaphor remains prohibited');
assertRejected('她的动作缠绕。', '缠', 'female-description vocabulary remains prohibited');

console.log('PASS V543 legacy narrative validator uses canonical global terms and contextual female-description checks');
