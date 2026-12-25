import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const rules=require('../.test-build/domain/playerJobInterviewAssessmentRules.js');
const assess=rules.calculatePlayerJobInterviewThresholdPreviewV1;
const row=(id,affinity)=>({
  characterId:id,name:id,
  interviewerToApplicantAffinity:affinity,
  applicantToInterviewerAffinity:0,
});

// One interviewer: either direct threshold independently succeeds.
let result=assess([row('one',50)],0);
assert.equal(result.signal,'direct-threshold');
assert.equal(result.relationshipDirectThresholdMet,true);
result=assess([row('one',-100)],70);
assert.equal(result.signal,'direct-threshold');
assert.equal(result.professionDirectThresholdMet,true);

// The compensatory branch is reachable for the documented 30s relation + 50s skill example.
result=assess([row('one',35)],55);
assert.equal(result.consideredInterviewerIds[0],'one');
assert.equal(result.normalizedRelationshipScore,68);
assert.equal(result.compositeScore,62);
assert.equal(result.compositeThreshold,60);
assert.equal(result.signal,'composite-threshold');
assert.equal(result.finalOutcome,false);

// Lower combined evidence remains below the preview threshold.
result=assess([row('one',30)],50);
assert.equal(result.compositeScore,58);
assert.equal(result.signal,'below-preview-threshold');

// Two interviewers: both relations must reach 50 for the relation-only direct gate.
result=assess([row('a',50),row('b',50)],0);
assert.equal(result.relationshipDirectThresholdMet,true);
assert.equal(result.signal,'direct-threshold');
result=assess([row('a',50),row('b',49)],0);
assert.equal(result.relationshipDirectThresholdMet,false);
assert.equal(result.signal,'below-preview-threshold');

// If both direct gates are narrowly missed, averaged relationship plus profession fit can compensate.
result=assess([row('a',40),row('b',35)],55);
assert.equal(result.averageInterviewerToApplicantAffinity,37.5);
assert.equal(result.normalizedRelationshipScore,69);
assert.equal(result.compositeScore,62);
assert.equal(result.signal,'composite-threshold');

// Three interviewers: only the two highest interviewer->applicant values are included.
result=assess([row('high',70),row('mid',35),row('low',-90)],55);
assert.deepEqual(result.consideredInterviewerIds,['high','mid']);
assert.equal(result.averageInterviewerToApplicantAffinity,52.5);
assert.equal(result.relationshipDirectThresholdMet,false);
assert.equal(result.signal,'composite-threshold');

// A third low relationship never drags down the selected top-two pair.
result=assess([row('b',55),row('a',55),row('low',-100)],0);
assert.deepEqual(result.consideredInterviewerIds,['a','b']);
assert.equal(result.relationshipDirectThresholdMet,true);
assert.equal(result.signal,'direct-threshold');

// Invalid domains remain fail-closed.
assert.throws(()=>assess([],50),/THRESHOLD_INTERVIEWER_SET_INVALID/);
assert.throws(()=>assess([row('x',101)],50),/THRESHOLD_INTERVIEWER_SET_INVALID/);
assert.throws(()=>assess([row('x',0)],101),/THRESHOLD_PROFESSION_SCORE_INVALID/);
console.log('V457 PRE-10 relationship/profession direct gates, reachable compensatory threshold, 1/2/3 interviewer policy — PASS');
