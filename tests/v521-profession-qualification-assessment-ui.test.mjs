import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync('components/ProfessionQualificationAssessmentPanel.tsx', 'utf8');
const libraryPanel = readFileSync('components/ProfessionQualificationLibraryPanel.tsx', 'utf8');
const worldStore = readFileSync('stores/useWorldStore.ts', 'utf8');
const service = readFileSync('services/professionQualificationAssessmentService.ts', 'utf8');

assert.match(libraryPanel, /ProfessionQualificationAssessmentPanel/u,
  'the assessment panel must be reachable from the existing qualification library');
assert.match(libraryPanel, /资格考核记录/u);
assert.match(panel, /recordProfessionQualificationAssessment/u,
  'the UI must use the authoritative WorldStore mutation, not write state directly');
assert.match(panel, /当前主角必须是本次考核的有效评审人之一/u,
  'the player actor must be one of the authorized reviewers');
assert.match(panel, /当前主角不是该机构本次考核的授权评审人/u);
assert.match(panel, /resolveProfessionQualificationAssessmentReviewerOptionsV1/u,
  'reviewer choices must come from the same domain authority resolver as the command');
assert.match(panel, /不声称已核验外部文件/u,
  'manual evidence references must not be presented as independently verified source artifacts');
assert.match(worldStore, /recordProfessionQualificationAssessment: async input/u);
assert.match(service, /world\.profession-qualification-assessment\.record/u);
assert.doesNotMatch(panel, /outcome\s*:\s*['"]passed['"]/u,
  'the UI cannot submit a trusted pass/fail value');
assert.match(panel, /通过\/未通过由资格定义的最低分数策略计算/u);

console.log('PRE-09/V521-03 assessment UI wiring and authority-boundary tests passed');
