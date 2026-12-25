import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel=readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
const domain=readFileSync(new URL('../domain/professionDefinitionCatalog.ts',import.meta.url),'utf8');
for(const key of ['promotionRulesJson','careerTransitionsJson','retirementPolicyJson','salaryPolicyJson','uniquenessPolicyJson','privateServicePolicyJson']) assert.ok(panel.includes(key),key);
for(const key of [
 'promotionRules: JSON.parse(promotionRulesJson)',
 'careerTransitions: JSON.parse(careerTransitionsJson)',
 'retirementPolicy: JSON.parse(retirementPolicyJson)',
 'salaryPolicy: JSON.parse(salaryPolicyJson)',
 'uniquenessPolicy: JSON.parse(uniquenessPolicyJson)',
]) assert.ok(panel.includes(key),key);
assert.ok(panel.includes('职业晋升规则 JSON'));
assert.ok(panel.includes('转职/职业演化路径 JSON'));
assert.ok(panel.includes('薪酬策略 JSON'));
assert.ok(panel.includes('退役策略 JSON'));
assert.ok(panel.includes('职业唯一性策略 JSON'));
assert.ok(domain.includes('PROMOTION_RANGE'));
assert.ok(domain.includes('TRANSITION_TARGET'));
assert.ok(domain.includes('SALARY_RANGE'));
assert.ok(domain.includes('RETIREMENT_POLICY'));
assert.ok(domain.includes('UNIQUENESS_METADATA_REQUIRED'));
console.log('V473 profession promotion, career transition, salary, retirement and uniqueness policy editor — PASS');
