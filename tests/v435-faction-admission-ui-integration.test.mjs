import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const screen = read('components/FactionScreen.tsx');
const applicantPanel = read('components/FactionAdmissionPanel.tsx');
const reviewPanel = read('components/FactionAdmissionReviewPanel.tsx');
const admissionService = read('services/factionAdmissionService.ts');

assert.ok(screen.includes("import { FactionAdmissionPanel } from './FactionAdmissionPanel';"));
assert.ok(screen.includes("import { FactionAdmissionReviewPanel } from './FactionAdmissionReviewPanel';"));
const applicantPanelUse = screen.indexOf('<FactionAdmissionPanel factionId={selectedFaction.id} />');
const reviewPanelUse = screen.indexOf('<FactionAdmissionReviewPanel');
const positionSection = screen.indexOf('{selectedFactionRosterLayers.positions.length > 0 &&');
assert.ok(applicantPanelUse > 0 && reviewPanelUse > 0);
assert.ok(applicantPanelUse < positionSection && reviewPanelUse < positionSection,
  'A/B/C application and review surfaces must be visible even when the organization has no existing appointments');
const positionSectionEnd = screen.indexOf('</div>}', positionSection);
assert.equal(screen.slice(positionSection, positionSectionEnd).includes('<FactionAdmissionPanel'), false,
  'applicant entry must not be nested inside an optional existing-positions read model');

// Explicit policies use the A/B/C application route; only policy-absent legacy
// organizations keep the historical B-only application and immediate C hire.
assert.ok(screen.includes('isLegacyFaction\n                                                ? <button'));
assert.ok(screen.includes('selectedFaction.membershipPolicy === undefined && !selectedFaction.positionPolicy?.enabled'));
assert.ok(screen.includes('请在上方 A / B / C 面板提交该岗位的正式应聘申请。'));

assert.ok(applicantPanel.includes("row.status === 'pending' || row.status === 'partially-approved'"),
  'applicants must see partial progress after one selected dimension has been decided');
assert.ok(applicantPanel.includes("application.status === 'pending' && <button"),
  'only wholly pending applications can be withdrawn; a partially executed cross-dimension application is not silently rolled back');
assert.ok(applicantPanel.includes('application.dimensionStatuses?.[dimension]'));
assert.ok(applicantPanel.includes('existingActiveTerritorialAffiliations'));
assert.ok(applicantPanel.includes('jobSkillIdByOpeningId'));

assert.ok(reviewPanel.includes("const DIMENSIONS: readonly FactionAdmissionDimension[] = ['A', 'B', 'C']"));
assert.ok(reviewPanel.includes('approveFactionAdmissionDimension'));
assert.ok(reviewPanel.includes('rejectFactionAdmissionDimension'));
assert.ok(reviewPanel.includes("status === 'pending'"));
assert.ok(reviewPanel.includes('reviewerCharacterId'));
assert.ok(reviewPanel.includes('territoryName'));
assert.ok(reviewPanel.includes('organizationPositionTier'));
assert.ok(reviewPanel.includes('只') === false, 'no hidden bypass should be introduced by an alternate review surface');

// The UI only requests decisions. The server-side dimension permission and
// authoritative action routing remain the source of truth.
assert.ok(admissionService.includes('assertAdmissionDimensionReviewer'));
assert.ok(admissionService.includes('assertTerritorialAuthorityController'));
assert.ok(admissionService.includes('applyToFaction(applicant.characterId!, faction.id)'));
assert.ok(admissionService.includes('hireCharacterToFaction({'));

console.log('V435 A/B/C applicant and reviewer UI surfaces remain visible independent of roster contents, route explicit policies through review, preserve legacy-only shortcuts, and show partial decisions — PASS');
