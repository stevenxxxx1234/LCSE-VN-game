import assert from 'node:assert/strict';
import { assessMetaLogic, mergeMetaLogicVerdicts } from '../.test-build/domain/lcse/metaLogic.js';
import { validateNmindNode, validateThinkGraph, mergeThinkGraphBranches, planThinkGraphExecution } from '../.test-build/domain/lcse/thinkGraph.js';

const meta = {
  schemaVersion: 1, contextId: 'meta-1', contextVersion: 1, ruleSetRef: 'rules-core', ruleSetVersion: '1',
  scopeId: 'scope-local', scopeVersion: 'v1', logicLevel: 'INSTANCE', precision: 'FUNCTIONAL',
  dimensions: ['IDENTITY','RELATION','CONSTRAINT','EVIDENCE','TARGET','RESULT_CORRESPONDENCE'],
  identityPolicy: 'PRESERVE', constraintVerdicts:{pId:'TRUE',pExec:'TRUE',pTask:'TRUE'}, inputVersions: [{structureRef:'input-a',structureType:'Character',version:'1'},{structureRef:'input-a-target',structureType:'Item',version:'1'}],
  requiredOutputTypes: ['CharacterAssessment'], evidenceRefs: ['evidence-1'],
  nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS'
};
const computationScope = {schemaVersion:1,computationId:'comp-1',computationVersion:1,logicLevel:'INSTANCE',semanticScope:{scopeId:'scope-local',version:'v1',description:'local test scope'},precision:'FUNCTIONAL',mode:'LOCAL_OPEN',targetAnchors:[{targetRef:'input-a',structureType:'Character',anchorKind:'KNOWN_SEMANTIC',sourceRef:'source-a',semanticBaseRef:'semantic-character',isProofPremise:false}],includedStructureRefs:['input-a','input-a-target'],excludedStructureRefs:[],unknownBoundaryRefs:['unknown-frontier'],dimensions:['IDENTITY','RELATIONS'],temporalBoundary:{from:0,to:100,timeModel:'world-tick'},spatialBoundary:{mode:'LOCAL',regionRefs:['region-a']},invalidatedBy:['TARGET_VERSION','RULE_VERSION','EVIDENCE_VERSION','SCOPE_CHANGE'],budget:{maxStructures:20,maxRelations:20,maxCandidateEvaluations:20},nonPromotionRule:'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS'};
const obligations = meta.dimensions.map((dimension, i) => ({obligationId:`obl-${i}`,dimension,description:`${dimension} assessed`,verdict:'TRUE',evidenceRefs:['evidence-1']}));
const node = {
  nodeId:'nmind-a',kind:'NMIND',evaluatorRef:'evaluator-character',evaluatorVersion:'1',
  inputs:[{ref:'input-a',structureType:'Character',version:'1',role:'INPUT'},{ref:'input-a-target',structureType:'Item',version:'1',role:'CONTEXT'}],
  outputs:[{ref:'output-a',structureType:'CharacterAssessment',version:'derived',role:'OUTPUT'}],
  metaLogic:meta,computationScope,obligations,domainRuleRef:'character-rules-v1',relationContext:[{relationId:'relation-a',relationType:'owns',fromRef:'input-a',toRef:'input-a-target',sourceRef:'evidence-1',verdict:'TRUE'}],constraintRefs:['constraint-a'],
  evidenceRefs:['evidence-1'],targetStructureTypes:['Character'],deterministic:true,readOnly:true,budget:{maxSteps:100,maxDurationMs:1000}
};
assert.deepEqual(validateNmindNode(node), []);
assert.equal(assessMetaLogic(meta, obligations).verdict, 'TRUE');
assert.equal(assessMetaLogic({...meta,constraintVerdicts:{pId:'TRUE',pExec:'UNKNOWN',pTask:'TRUE'}}, obligations).verdict, 'UNKNOWN');
assert.equal(assessMetaLogic({...meta,constraintVerdicts:{pId:'CONFLICT',pExec:'TRUE',pTask:'TRUE'}}, obligations).verdict, 'CONFLICT');
assert.equal(mergeMetaLogicVerdicts(['TRUE','FALSE']), 'CONFLICT');
assert.equal(mergeMetaLogicVerdicts(['UNKNOWN','TRUE']), 'TRUE');
assert.equal(mergeMetaLogicVerdicts(['UNKNOWN']), 'UNKNOWN');
assert.equal(mergeMetaLogicVerdicts(['FALSE','UNKNOWN']), 'FALSE');
assert.equal(assessMetaLogic(meta, obligations.slice(1)).issues.some(x => x.includes('META_DIMENSION_OBLIGATION_MISSING')), true);
assert.ok(validateNmindNode({...node, deterministic:false}).includes('NMIND_MUST_BE_DETERMINISTIC_READ_ONLY'));
assert.ok(validateNmindNode({...node, outputs:[{...node.outputs[0],structureType:'Other'}]}).includes('NMIND_META_OUTPUT_BINDING_MISMATCH'));
assert.ok(validateNmindNode({...node, computationScope:{...computationScope,semanticScope:{...computationScope.semanticScope,version:'v2'}}}).includes('NMIND_META_STRUCTURAL_SCOPE_MISMATCH'));
assert.ok(validateNmindNode(null).includes('NMIND_HEADER_INVALID'));
assert.ok(validateNmindNode({...node,relationContext:[{...node.relationContext[0],toRef:'not-in-inputs'}]}).includes('NMIND_RELATION_CONTEXT_INVALID'));

const graph = {
  schemaVersion:1,graphId:'graph-1',graphVersion:1,scopeId:'scope-local',scopeVersion:'v1',
  nodes:[{nodeId:'nmind-a',kind:'NMIND',nmind:node},{nodeId:'nmind-b',kind:'NMIND',nmind:{...node,nodeId:'nmind-b',inputs:[{ref:'input-b',structureType:'Item',version:'1',role:'INPUT'}],outputs:[{ref:'output-b',structureType:'ItemAssessment',version:'derived',role:'OUTPUT'}],metaLogic:{...meta,contextId:'meta-2',inputVersions:[{structureRef:'input-b',structureType:'Item',version:'1'}],requiredOutputTypes:['ItemAssessment']},relationContext:[],computationScope:{...computationScope,computationId:'comp-2',targetAnchors:[{...computationScope.targetAnchors[0],targetRef:'input-b',structureType:'Item'}],includedStructureRefs:['input-b']},obligations}}],
  edges:[],failurePolicy:'BLOCK_DEPENDENTS',budget:{maxNodeEvaluations:4,maxIterations:4,maxDurationMs:10000},
  cancellation:{allowed:true,cancellationTokenRef:'cancel-1',propagateToDescendants:true}
};
const valid = validateThinkGraph(graph);
assert.equal(valid.valid,true, valid.errors.join(','));
assert.deepEqual(valid.topologicalLayers,[['nmind-a','nmind-b']]);
assert.deepEqual(valid.parallelGroups,[['nmind-a','nmind-b']]);
const serialGraph = {...graph,nodes:[graph.nodes[0],{nodeId:'nmind-b',kind:'NMIND',nmind:{...node,nodeId:'nmind-b',inputs:[{ref:'output-a',structureType:'CharacterAssessment',version:'derived',role:'INPUT'}],outputs:[{ref:'output-b',structureType:'FinalAssessment',version:'derived',role:'OUTPUT'}],metaLogic:{...meta,contextId:'meta-serial',inputVersions:[{structureRef:'output-a',structureType:'CharacterAssessment',version:'derived'}],requiredOutputTypes:['FinalAssessment']},relationContext:[],computationScope:{...computationScope,computationId:'comp-serial',targetAnchors:[{...computationScope.targetAnchors[0],targetRef:'output-a',structureType:'CharacterAssessment'}],includedStructureRefs:['output-a']},obligations}}],edges:[{edgeId:'serial-edge',fromNodeId:'nmind-a',toNodeId:'nmind-b',kind:'DATA',structureRefs:['output-a']}]};
const firstWave = planThinkGraphExecution({graph:serialGraph,completedResults:[],cancellationRequested:false,consumedNodeEvaluations:0,consumedDurationMs:0,consumedIterations:0});
assert.deepEqual(firstWave.executableLayers,[['nmind-a']]);
assert.equal(firstWave.executableLayers.flat().includes('nmind-b'),false);
const secondWave = planThinkGraphExecution({graph:serialGraph,completedResults:[{nodeId:'nmind-a',verdict:'TRUE',status:'COMPLETED',outputRefs:node.outputs,traceRef:'trace-a'}],cancellationRequested:false,consumedNodeEvaluations:1,consumedDurationMs:10,consumedIterations:0});
assert.deepEqual(secondWave.executableLayers,[['nmind-b']]);
const failedWave = planThinkGraphExecution({graph:serialGraph,completedResults:[{nodeId:'nmind-a',verdict:'FALSE',status:'FAILED',outputRefs:[],traceRef:'trace-fail'}],cancellationRequested:false,consumedNodeEvaluations:1,consumedDurationMs:10,consumedIterations:0});
assert.equal(failedWave.state,'FAILED');
assert.deepEqual(failedWave.blockedNodeIds,['nmind-b']);
const hiddenDependencyGraph = {...graph,nodes:[graph.nodes[0],{...graph.nodes[1],nmind:{...graph.nodes[1].nmind,inputs:[{ref:'output-a',structureType:'CharacterAssessment',version:'derived',role:'INPUT'}],metaLogic:{...meta,inputVersions:[{structureRef:'output-a',structureType:'CharacterAssessment',version:'derived'}]}}}]};
assert.equal(validateThinkGraph(hiddenDependencyGraph).errors.some(x => x.startsWith('PARALLEL_HIDDEN_DEPENDENCY:')),true);
const readyPlan = planThinkGraphExecution({graph,completedResults:[],cancellationRequested:false,consumedNodeEvaluations:0,consumedDurationMs:0,consumedIterations:0});
assert.equal(readyPlan.state,'READY');
assert.deepEqual(readyPlan.executableLayers,[['nmind-a','nmind-b']]);
const cancelPlan = planThinkGraphExecution({graph,completedResults:[],cancellationRequested:true,consumedNodeEvaluations:0,consumedDurationMs:0,consumedIterations:0});
assert.equal(cancelPlan.state,'CANCELLED');
assert.deepEqual(cancelPlan.cancelledNodeIds,['nmind-a','nmind-b']);
const branchGraph = {...graph,nodes:[{nodeId:'branch-1',kind:'BRANCH',branch:{predicateRef:'predicate-1',predicateEvaluatorRef:'branch-evaluator',evidenceRefs:['evidence-1'],trueEdgeId:'branch-true',falseEdgeId:'branch-false',deterministic:true}},...graph.nodes],edges:[{edgeId:'branch-true',fromNodeId:'branch-1',toNodeId:'nmind-a',kind:'BRANCH_TRUE'},{edgeId:'branch-false',fromNodeId:'branch-1',toNodeId:'nmind-b',kind:'BRANCH_FALSE'}],budget:{...graph.budget,maxNodeEvaluations:5}};
assert.equal(validateThinkGraph(branchGraph).valid,true);
const branchPlan = planThinkGraphExecution({graph:branchGraph,completedResults:[{nodeId:'branch-1',verdict:'TRUE',status:'COMPLETED',outputRefs:[],traceRef:'trace-branch'}],cancellationRequested:false,consumedNodeEvaluations:1,consumedDurationMs:1,consumedIterations:0});
assert.deepEqual(branchPlan.executableLayers,[['nmind-a']]);
assert.deepEqual(branchPlan.dispositions.filter(x => x.disposition === 'SKIPPED').map(x => x.nodeId),['nmind-b']);
assert.deepEqual(validateThinkGraph(branchGraph).parallelGroups,[]);
const failFastPlan = planThinkGraphExecution({graph:{...graph,failurePolicy:'FAIL_FAST'},completedResults:[{nodeId:'nmind-a',verdict:'FALSE',status:'FAILED',outputRefs:[],traceRef:'trace-fail'}],cancellationRequested:false,consumedNodeEvaluations:1,consumedDurationMs:1,consumedIterations:0});
assert.equal(failFastPlan.state,'FAILED');
assert.deepEqual(failFastPlan.executableLayers,[]);
assert.equal(validateThinkGraph({...graph,edges:[{edgeId:'e1',fromNodeId:'nmind-a',toNodeId:'nmind-b',kind:'DATA',structureRefs:['output-a']}]}).errors.includes('DATA_EDGE_TYPE_OR_IDENTITY_MISMATCH:e1'),true);
assert.equal(validateThinkGraph({...graph,edges:[{edgeId:'e1',fromNodeId:'nmind-a',toNodeId:'nmind-b',kind:'CONTROL'},{edgeId:'e2',fromNodeId:'nmind-b',toNodeId:'nmind-a',kind:'CONTROL'}]}).errors.includes('THINK_GRAPH_CYCLE_OR_UNBOUNDED_FEEDBACK'),true);
assert.equal(validateThinkGraph({...graph,nodes:[...graph.nodes,{nodeId:'iter-1',kind:'ITERATION',iteration:{bodyNodeIds:['nmind-a'],maxIterations:5,stopWhenRef:'stop-1',onBudgetExhaustion:'RETURN_UNKNOWN'}}]}).errors.includes('ITERATION_EXCEEDS_GRAPH_BUDGET:iter-1'),true);
const boundedIterationGraph = {...graph,nodes:[...graph.nodes,{nodeId:'iter-1',kind:'ITERATION',iteration:{bodyNodeIds:['nmind-a'],maxIterations:2,stopWhenRef:'stop-1',onBudgetExhaustion:'RETURN_UNKNOWN'}}],budget:{...graph.budget,maxIterations:2,maxNodeEvaluations:4}};
assert.equal(validateThinkGraph(boundedIterationGraph).valid,true);
const exhaustedIterationPlan = planThinkGraphExecution({graph:boundedIterationGraph,completedResults:[],cancellationRequested:false,consumedNodeEvaluations:0,consumedDurationMs:0,consumedIterations:1});
assert.equal(exhaustedIterationPlan.state,'READY');
assert.equal(exhaustedIterationPlan.blockedNodeIds.includes('iter-1'),true);

const branchBase = {status:'COMPLETED',traceRef:'trace-a',outputRefs:[]};
const merged = mergeThinkGraphBranches({policy:'EVIDENCE_JOIN',expectedNodeIds:['a','b'],results:[{...branchBase,nodeId:'a',verdict:'TRUE'},{...branchBase,nodeId:'b',verdict:'CONFLICT'}]});
assert.equal(merged.verdict,'CONFLICT');
assert.deepEqual(merged.conflictingBranchNodeIds,['b']);
const unknown = mergeThinkGraphBranches({policy:'DECLARED_BRANCHES',expectedNodeIds:['a','b'],results:[{...branchBase,nodeId:'a',verdict:'TRUE'},{...branchBase,nodeId:'b',verdict:'UNKNOWN',status:'NEEDS_EVIDENCE'}]});
assert.equal(unknown.verdict,'UNKNOWN');
assert.deepEqual(unknown.unresolvedBranchNodeIds,['b']);
const conditionalMerge = mergeThinkGraphBranches({policy:'DECLARED_BRANCHES',expectedNodeIds:['a','b'],results:[{...branchBase,nodeId:'a',verdict:'TRUE'},{...branchBase,nodeId:'b',verdict:'UNKNOWN',status:'SKIPPED',skipReason:'BRANCH_NOT_SELECTED'}]});
assert.equal(conditionalMerge.verdict,'TRUE');
assert.deepEqual(conditionalMerge.unresolvedBranchNodeIds,[]);
const missing = mergeThinkGraphBranches({policy:'ALL_REQUIRED',expectedNodeIds:['a','b'],results:[{...branchBase,nodeId:'a',verdict:'TRUE'}]});
assert.ok(missing.issues.includes('BRANCH_RESULT_SET_MISMATCH'));
assert.ok(mergeThinkGraphBranches({policy:'BAD',expectedNodeIds:[],results:[]}).issues.includes('BRANCH_MERGE_INPUT_INVALID'));
const malformedResultPlan = planThinkGraphExecution({graph,completedResults:[{nodeId:'unknown-node',verdict:'TRUE',status:'COMPLETED',outputRefs:[],traceRef:'trace-x'}],cancellationRequested:false,consumedNodeEvaluations:0,consumedDurationMs:0,consumedIterations:0});
assert.equal(malformedResultPlan.state,'FAILED');
console.log('V20.65.20 V303 MetaLogic, Nmind, ThinkGraph validation, deterministic layers, cycle/budget guards and four-valued merge tests passed.');
