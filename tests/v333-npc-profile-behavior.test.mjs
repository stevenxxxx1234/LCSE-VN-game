import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decideNpcIntent } from '../.test-build/domain/npcAgentRules.js';

const base = {
  characterId: 'char_12345678', name: '行为测试 NPC', gender: '男性', age: 25, ageInDays: 9125, lifespanDays: 30000,
  description: '一名有自己生活目标的角色', personalityTraitsText: '内向，偏好独处',
  preferences: { text: '喜欢安静', isLocked: false }, professions: [], assets: {}, skills: [], stats: [], attributes: [],
  affinities: [], relationships: [], equipment: {}, isFollowed: false, lifeStatus: 'alive',
  npcAgent: {
    schemaVersion: 1, lastDecisionAtHours: 0, memories: [], currentIntent: undefined,
    goals: [
      { id: 'goal-social', type: 'socialize', description: '维持重要人际关系', priority: 30, status: 'active', createdAtHours: 0 },
      { id: 'goal-study', type: 'improve_ability', description: '提升专业能力', priority: 32, status: 'active', createdAtHours: 0 },
    ],
  },
};

const initialOnly = decideNpcIntent(base, 6);
assert.equal(initialOnly.goal.id, 'goal-study', 'initial introversion should influence but not delete social goals');
const evolved = {
  ...base,
  profileMemory: {
    schemaVersion: 1, ruleId: 'character-profile-memory-v1', policyId: 'character-profile-policy', policyVersion: 1,
    initial: { description: '一名有自己生活目标的角色', personalityTraitsText: '内向，偏好独处', preferencesText: '喜欢安静', locked: { description: false, personalityTraitsText: false, preferencesText: false } },
    current: { description: '经历后更愿意主动结识朋友', personalityTraitsText: '逐渐外向', preferencesText: '喜欢社交，热衷交友' },
    updateMode: { description: 'consolidate', personalityTraitsText: 'consolidate', preferencesText: 'consolidate' }, lastProfileUpdateAtHours: 6,
  },
};
const afterExperience = decideNpcIntent(evolved, 12);
assert.equal(afterExperience.goal.id, 'goal-social', 'current profile evolution must be combined with initial settings and can change NPC goal ranking');
assert.equal(afterExperience.action, 'socialize');
assert.equal(afterExperience.profile.behaviorPolicyId, 'npc-behavior-profile-policy');
assert.equal(afterExperience.profile.behaviorPolicyVersion, 2);

const interactionEngine = readFileSync('services/interactionEngine.ts', 'utf8');
assert.match(interactionEngine, /buildCharacterBehaviorProfile\(female\)\.preferences\.text/);

const noSignal = decideNpcIntent({ ...base, personalityTraitsText: '', description: '', profileMemory: undefined }, 6);
assert.equal(noSignal.goal.id, 'goal-study', 'without explicit profile signals, existing priority ordering remains unchanged');
console.log('V20.70 NPC behavior profile policy: initial/current conjunction, weighted current evolution, and no-signal compatibility — PASS');
