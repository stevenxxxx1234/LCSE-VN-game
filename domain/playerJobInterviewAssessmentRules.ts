import { assertWorldTextAllowed } from './worldContentPolicy';

export interface PlayerJobInterviewStrategyAssessmentJobV1 {
  jobOpeningId: string; title: string; description: string;
  requiredSkillCategory: string; requiredSkillSubCategory: string;
  minimumSkillTier: number; positionTier: number;
  department?: string; businessDomain?: string;
}
export interface PlayerJobInterviewStrategyAssessmentInterviewerV1 {
  characterId: string; name: string; gender: '男性' | '女性'; age: number;
  interviewRole: string; departmentPerspective: string;
  description: string; personalityTraitsText: string; motivation: string; preferencesText: string;
}
export interface PlayerJobInterviewStrategyAssessmentItemV1 {
  itemId: string; name: string; description: string; category: string; type: string; grade: string; value: number;
}
export interface PlayerJobInterviewStrategyAssessmentContextV1 {
  schemaVersion: 1; applicationId: string; factionName: string; roundNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7; organizationType?: string;
  jobs: PlayerJobInterviewStrategyAssessmentJobV1[];
  interviewers: PlayerJobInterviewStrategyAssessmentInterviewerV1[];
  strategy: {
    generalText: string; mode: 'story' | 'erotic';
    itemOffer?: { targetKind: 'faction' | 'interviewer'; targetName: string; description: string; items: PlayerJobInterviewStrategyAssessmentItemV1[] };
    cashOffer?: { amount: number; purpose: 'bribe' | 'capital-injection' | 'equity-investment'; description: string };
    affectionOffer?: { description: string; targetNames: string[] };
  };
}
export interface PlayerJobInterviewStrategyTextAssessmentV1 {
  schemaVersion: 1; applicationId: string; strategyRequestFingerprint: string;
  overall: {
    logicScore: number; causalScore: number; jobAlignmentScore: number; targetSpecificityScore: number;
    summary: string; evidenceQuotes: string[];
  };
  interviewerReviews: Array<{ characterId: string; targetingScore: number; summary: string; evidenceQuotes: string[] }>;
  itemOfferReview?: { relevanceScore: number; summary: string; evidenceQuotes: string[] };
  cashOfferReview?: { purposeFitScore: number; summary: string; evidenceQuotes: string[] };
  affectionOfferReview?: { coherenceScore: number; summary: string; evidenceQuotes: string[] };
  riskFlags: string[];
}
export interface PlayerJobInterviewProfessionFitJobV1 {
  jobOpeningId: string; title: string; skillId: string; skillName: string;
  skillTier: number; minimumSkillTier: number; positionTier: number; matchScore: number;
}
export interface PlayerJobInterviewProfessionFitV1 { overallScore: number; jobs: PlayerJobInterviewProfessionFitJobV1[]; }
export interface PlayerJobInterviewInterviewerRelationV1 {
  characterId: string; name: string;
  interviewerToApplicantAffinity: number; applicantToInterviewerAffinity: number;
}
export interface PlayerJobInterviewThresholdPreviewV1 {
  ruleVersion: 'pre10-interview-threshold-preview-v1'; finalOutcome: false;
  consideredInterviewerIds: string[]; averageInterviewerToApplicantAffinity: number;
  relationshipDirectThresholdMet: boolean; professionDirectThresholdMet: boolean;
  normalizedRelationshipScore: number; professionMatchScore: number;
  compositeScore: number; compositeThreshold: 60;
  signal: 'direct-threshold' | 'composite-threshold' | 'below-preview-threshold';
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function keys(value: Record<string, unknown>, allowed: readonly string[], label: string): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_UNKNOWN_FIELD:' + label);
}
function textValue(value: unknown, label: string, max: number, required = true): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_TEXT_INVALID:' + label);
  const normalized = value.trim();
  if (normalized) assertWorldTextAllowed(normalized, label);
  return normalized;
}
function intValue(value: unknown, label: string, min: number, max: number): number {
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > max) throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTEGER_INVALID:' + label);
  return Number(value);
}
function validateJob(value: unknown): PlayerJobInterviewStrategyAssessmentJobV1 {
  if (!record(value)) throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_JOB_INVALID');
  keys(value,['jobOpeningId','title','description','requiredSkillCategory','requiredSkillSubCategory','minimumSkillTier','positionTier','department','businessDomain'],'job');
  return {
    jobOpeningId:textValue(value.jobOpeningId,'岗位 ID',160), title:textValue(value.title,'岗位名称',100),
    description:textValue(value.description,'岗位说明',1200,false),
    requiredSkillCategory:textValue(value.requiredSkillCategory,'技能类别',80),
    requiredSkillSubCategory:textValue(value.requiredSkillSubCategory,'技能方向',100),
    minimumSkillTier:intValue(value.minimumSkillTier,'岗位最低技能等阶',1,12),
    positionTier:intValue(value.positionTier,'岗位技能等阶',1,12),
    ...(value.department!==undefined?{department:textValue(value.department,'岗位部门',80,false)}:{}),
    ...(value.businessDomain!==undefined?{businessDomain:textValue(value.businessDomain,'岗位领域',100,false)}:{}),
  };
}
function validateInterviewer(value: unknown): PlayerJobInterviewStrategyAssessmentInterviewerV1 {
  if (!record(value)) throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_INVALID');
  keys(value,['characterId','name','gender','age','interviewRole','departmentPerspective','description','personalityTraitsText','motivation','preferencesText'],'interviewer');
  if(value.gender!=='男性'&&value.gender!=='女性')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_GENDER_INVALID');
  return {
    characterId:textValue(value.characterId,'面试官 CharacterId',180), name:textValue(value.name,'面试官姓名',50),
    gender:value.gender, age:intValue(value.age,'面试官年龄',18,150),
    interviewRole:textValue(value.interviewRole,'面试官角色',80),
    departmentPerspective:textValue(value.departmentPerspective,'面试官部门视角',100),
    description:textValue(value.description,'人物简介',1200,false),
    personalityTraitsText:textValue(value.personalityTraitsText,'人物性格',1200,false),
    motivation:textValue(value.motivation,'人物动机',600,false),
    preferencesText:textValue(value.preferencesText,'人物偏好',1000,false),
  };
}
export function validatePlayerJobInterviewStrategyAssessmentContextV1(value: unknown): PlayerJobInterviewStrategyAssessmentContextV1 {
  if(!record(value))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CONTEXT_INVALID');
  keys(value,['schemaVersion','applicationId','factionName','roundNumber','organizationType','jobs','interviewers','strategy'],'context');
  if(value.schemaVersion!==1)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CONTEXT_VERSION_INVALID');
  const applicationId=textValue(value.applicationId,'申请 ID',180), factionName=textValue(value.factionName,'组织名称',100);
  const roundNumber=intValue(value.roundNumber,'面试轮次',1,7) as 1|2|3|4|5|6|7;
  const organizationType=value.organizationType===undefined?undefined:textValue(value.organizationType,'组织类型',80,false);
  if(!Array.isArray(value.jobs)||value.jobs.length<1||value.jobs.length>50)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_JOB_SET_INVALID');
  const jobs=value.jobs.map(validateJob);
  if(new Set(jobs.map(row=>row.jobOpeningId)).size!==jobs.length||jobs.some(row=>row.minimumSkillTier>row.positionTier))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_JOB_SET_DUPLICATE_OR_INVALID');
  if(!Array.isArray(value.interviewers)||value.interviewers.length<1||value.interviewers.length>3)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_SET_INVALID');
  const interviewers=value.interviewers.map(validateInterviewer);
  if(new Set(interviewers.map(row=>row.characterId)).size!==interviewers.length)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_DUPLICATE');
  if(!record(value.strategy))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_STRATEGY_INVALID');
  keys(value.strategy,['generalText','mode','itemOffer','cashOffer','affectionOffer'],'strategy');
  if(value.strategy.mode!=='story'&&value.strategy.mode!=='erotic')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_MODE_INVALID');
  const generalText=textValue(value.strategy.generalText,'总策略文本',4000);
  let itemOffer:PlayerJobInterviewStrategyAssessmentContextV1['strategy']['itemOffer'];
  if(value.strategy.itemOffer!==undefined){
    if(!record(value.strategy.itemOffer))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_OFFER_INVALID');
    keys(value.strategy.itemOffer,['targetKind','targetName','description','items'],'itemOffer');
    const targetKind=value.strategy.itemOffer.targetKind;
    if(targetKind!=='faction'&&targetKind!=='interviewer')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_TARGET_INVALID');
    const targetName=textValue(value.strategy.itemOffer.targetName,'物品投入目标',100);
    if(targetKind==='faction'&&targetName!==factionName)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_FACTION_TARGET_INVALID');
    if(targetKind==='interviewer'&&!interviewers.some(row=>row.name===targetName))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_INTERVIEWER_TARGET_INVALID');
    if(!Array.isArray(value.strategy.itemOffer.items)||value.strategy.itemOffer.items.length<1||value.strategy.itemOffer.items.length>10)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_SET_INVALID');
    const items=value.strategy.itemOffer.items.map((raw,index)=>{
      if(!record(raw))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_INVALID:'+index);
      keys(raw,['itemId','name','description','category','type','grade','value'],'item');
      if(typeof raw.value!=='number'||!Number.isSafeInteger(raw.value)||raw.value<0)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_VALUE_INVALID');
      return {itemId:textValue(raw.itemId,'投入物品 ID',180),name:textValue(raw.name,'投入物品名称',100),description:textValue(raw.description,'投入物品说明',800,false),
        category:textValue(raw.category,'投入物品类别',80),type:textValue(raw.type,'投入物品类型',80),grade:textValue(raw.grade,'投入物品品质',80),value:raw.value};
    });
    if(new Set(items.map(row=>row.itemId)).size!==items.length)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_DUPLICATE');
    itemOffer={targetKind,targetName,description:textValue(value.strategy.itemOffer.description,'物品投入策略',2000),items};
  }
  let cashOffer:PlayerJobInterviewStrategyAssessmentContextV1['strategy']['cashOffer'];
  if(value.strategy.cashOffer!==undefined){
    if(!record(value.strategy.cashOffer))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CASH_OFFER_INVALID');
    keys(value.strategy.cashOffer,['amount','purpose','description'],'cashOffer');
    const amount=intValue(value.strategy.cashOffer.amount,'资金投入金额',0,Number.MAX_SAFE_INTEGER),purpose=value.strategy.cashOffer.purpose;
    if(purpose!=='bribe'&&purpose!=='capital-injection'&&purpose!=='equity-investment')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CASH_PURPOSE_INVALID');
    cashOffer={amount,purpose,description:textValue(value.strategy.cashOffer.description,'资金投入策略',2000)};
  }
  let affectionOffer:PlayerJobInterviewStrategyAssessmentContextV1['strategy']['affectionOffer'];
  if(value.strategy.affectionOffer!==undefined){
    if(!record(value.strategy.affectionOffer))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_AFFECTION_OFFER_INVALID');
    keys(value.strategy.affectionOffer,['description','targetNames'],'affectionOffer');
    if(!Array.isArray(value.strategy.affectionOffer.targetNames)||value.strategy.affectionOffer.targetNames.length<1)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_AFFECTION_TARGETS_INVALID');
    const targetNames=value.strategy.affectionOffer.targetNames.map((name,index)=>textValue(name,'情爱分支目标['+index+']',50));
    if(targetNames.some(name=>!interviewers.some(row=>row.name===name&&row.gender==='女性'))||value.strategy.mode!=='erotic')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_AFFECTION_MODE_OR_TARGET_INVALID');
    affectionOffer={description:textValue(value.strategy.affectionOffer.description,'情爱互动策略',2000),targetNames};
  }
  if(value.strategy.mode==='erotic'&&!affectionOffer)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_EROTIC_BRANCH_MISSING');
  return {schemaVersion:1,applicationId,factionName,roundNumber,...(organizationType?{organizationType}:{}),jobs,interviewers,
    strategy:{generalText,mode:value.strategy.mode,...(itemOffer?{itemOffer}:{}),...(cashOffer?{cashOffer}:{}),...(affectionOffer?{affectionOffer}:{})}};
}
function recordResponse(value:unknown,label:string):Record<string,unknown>{if(!record(value))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_RESPONSE_INVALID:'+label);return value;}
function summary(value:unknown,label:string):string{return textValue(value,label,600);}
function evidence(value:unknown,label:string,sources:readonly string[]):string[]{
  if(!Array.isArray(value)||value.length<1||value.length>5)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_EVIDENCE_INVALID:'+label);
  return value.map((raw,index)=>{const quote=textValue(raw,label+'.evidence['+index+']',200);if(quote.length<4||!sources.some(source=>source.includes(quote)))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_EVIDENCE_UNGROUNDED:'+label);return quote;});
}
function collectStrings(value:unknown):string[]{if(typeof value==='string')return value.trim()?[value]:[];if(Array.isArray(value))return value.flatMap(collectStrings);if(!record(value))return[];return Object.values(value).flatMap(collectStrings);}
export function validatePlayerJobInterviewStrategyTextAssessmentV1(value:unknown,contextInput:PlayerJobInterviewStrategyAssessmentContextV1,fingerprint:string):PlayerJobInterviewStrategyTextAssessmentV1{
  const context=validatePlayerJobInterviewStrategyAssessmentContextV1(contextInput),root=recordResponse(value,'root');
  keys(root,['schemaVersion','applicationId','strategyRequestFingerprint','overall','interviewerReviews','itemOfferReview','cashOfferReview','affectionOfferReview','riskFlags'],'response');
  if(root.schemaVersion!==1||root.applicationId!==context.applicationId||root.strategyRequestFingerprint!==fingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_RESPONSE_SCOPE_MISMATCH');
  const overallRaw=recordResponse(root.overall,'overall');keys(overallRaw,['logicScore','causalScore','jobAlignmentScore','targetSpecificityScore','summary','evidenceQuotes'],'overall');
  const sourceStrings=collectStrings(context);
  const overall={logicScore:intValue(overallRaw.logicScore,'策略逻辑分',0,100),causalScore:intValue(overallRaw.causalScore,'策略因果分',0,100),
    jobAlignmentScore:intValue(overallRaw.jobAlignmentScore,'岗位目标匹配分',0,100),targetSpecificityScore:intValue(overallRaw.targetSpecificityScore,'目标针对性分',0,100),
    summary:summary(overallRaw.summary,'策略总体评估'),evidenceQuotes:evidence(overallRaw.evidenceQuotes,'策略总体评估',sourceStrings)};
  if(!Array.isArray(root.interviewerReviews)||root.interviewerReviews.length!==context.interviewers.length)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_REVIEW_SET_INVALID');
  const seen=new Set<string>();
  const interviewerReviews=root.interviewerReviews.map((raw,index)=>{
    const row=recordResponse(raw,'interviewer['+index+']');keys(row,['characterId','targetingScore','summary','evidenceQuotes'],'interviewerReview');
    const characterId=textValue(row.characterId,'评估面试官 ID',180),interviewer=context.interviewers.find(x=>x.characterId===characterId);
    if(!interviewer||seen.has(characterId))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_SCOPE_INVALID');seen.add(characterId);
    const sources=[interviewer.name,interviewer.interviewRole,interviewer.departmentPerspective,interviewer.description,interviewer.personalityTraitsText,interviewer.motivation,interviewer.preferencesText,context.strategy.generalText];
    return {characterId,targetingScore:intValue(row.targetingScore,'面试官针对性分',0,100),summary:summary(row.summary,'面试官针对性评估'),evidenceQuotes:evidence(row.evidenceQuotes,'面试官针对性评估',sources)};
  });
  if(context.interviewers.some(row=>!seen.has(row.characterId)))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_REVIEW_MISSING');
  const generalSources=[context.strategy.generalText,...context.jobs.map(row=>row.title+' '+row.description)];
  const branchReview=(raw:unknown,present:boolean,scoreKey:string,label:string,sources:string[])=>{
    if(!present){if(raw!==undefined)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_UNEXPECTED_BRANCH_REVIEW:'+label);return undefined;}
    const row=recordResponse(raw,label);keys(row,[scoreKey,'summary','evidenceQuotes'],label);
    return {[scoreKey]:intValue(row[scoreKey],label+'评分',0,100),summary:summary(row.summary,label+'评估'),evidenceQuotes:evidence(row.evidenceQuotes,label+'评估',sources)};
  };
  const itemOfferReview=branchReview(root.itemOfferReview,!!context.strategy.itemOffer,'relevanceScore','itemOfferReview',
    context.strategy.itemOffer?[context.strategy.itemOffer.description,...context.strategy.itemOffer.items.flatMap(x=>[x.name,x.description]),...generalSources]:[]);
  const cashOfferReview=branchReview(root.cashOfferReview,!!context.strategy.cashOffer,'purposeFitScore','cashOfferReview',
    context.strategy.cashOffer?[context.strategy.cashOffer.description,...generalSources]:[]);
  const affectionOfferReview=branchReview(root.affectionOfferReview,!!context.strategy.affectionOffer,'coherenceScore','affectionOfferReview',
    context.strategy.affectionOffer?[context.strategy.affectionOffer.description,...context.strategy.affectionOffer.targetNames,...generalSources]:[]);
  if(!Array.isArray(root.riskFlags)||root.riskFlags.length>8)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_RISK_FLAGS_INVALID');
  const riskFlags=root.riskFlags.map((flag,index)=>textValue(flag,'风险提示['+index+']',100));
  return {schemaVersion:1,applicationId:context.applicationId,strategyRequestFingerprint:fingerprint,overall,interviewerReviews,
    ...(itemOfferReview?{itemOfferReview:itemOfferReview as PlayerJobInterviewStrategyTextAssessmentV1['itemOfferReview']}:{ }),
    ...(cashOfferReview?{cashOfferReview:cashOfferReview as PlayerJobInterviewStrategyTextAssessmentV1['cashOfferReview']}:{ }),
    ...(affectionOfferReview?{affectionOfferReview:affectionOfferReview as PlayerJobInterviewStrategyTextAssessmentV1['affectionOfferReview']}:{ }),
    riskFlags};
}
export function calculatePlayerJobInterviewProfessionFitV1(input:{
  jobs:Array<{jobOpeningId:string;title:string;requiredSkillCategory:string;requiredSkillSubCategory:string;minimumSkillTier:number;positionTier:number;selectedSkillId:string}>;
  skills:Array<{id:string;name:string;tier:number;category?:string;subCategory?:string}>;
}):PlayerJobInterviewProfessionFitV1{
  if(!Array.isArray(input.jobs)||input.jobs.length<1||input.jobs.length>50||new Set(input.jobs.map(x=>x.jobOpeningId)).size!==input.jobs.length)throw new Error('PLAYER_JOB_INTERVIEW_PROFESSION_FIT_JOB_SET_INVALID');
  const jobs=input.jobs.map(opening=>{
    if(!Number.isInteger(opening.minimumSkillTier)||!Number.isInteger(opening.positionTier)||opening.minimumSkillTier<1||opening.positionTier<opening.minimumSkillTier||opening.positionTier>12)throw new Error('PLAYER_JOB_INTERVIEW_PROFESSION_FIT_OPENING_INVALID');
    const matches=input.skills.filter(skill=>skill.id===opening.selectedSkillId);
    if(matches.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_PROFESSION_FIT_SKILL_UNKNOWN_OR_AMBIGUOUS:'+opening.jobOpeningId);
    const skill=matches[0];
    if(!Number.isInteger(skill.tier)||skill.tier<opening.minimumSkillTier||skill.category!==opening.requiredSkillCategory||skill.subCategory!==opening.requiredSkillSubCategory)throw new Error('PLAYER_JOB_INTERVIEW_PROFESSION_FIT_SKILL_NO_LONGER_ELIGIBLE:'+opening.jobOpeningId);
    const matchScore=Math.max(0,Math.min(100,Math.round(skill.tier/opening.positionTier*100)));
    return {jobOpeningId:opening.jobOpeningId,title:opening.title,skillId:skill.id,skillName:skill.name,skillTier:skill.tier,minimumSkillTier:opening.minimumSkillTier,positionTier:opening.positionTier,matchScore};
  }).sort((a,b)=>a.jobOpeningId.localeCompare(b.jobOpeningId));
  return {overallScore:Math.round(jobs.reduce((sum,row)=>sum+row.matchScore,0)/jobs.length),jobs};
}
export function calculatePlayerJobInterviewThresholdPreviewV1(interviewers:readonly PlayerJobInterviewInterviewerRelationV1[],professionMatchScore:number):PlayerJobInterviewThresholdPreviewV1{
  if(!Array.isArray(interviewers)||interviewers.length<1||interviewers.length>3||new Set(interviewers.map(x=>x.characterId)).size!==interviewers.length||
    interviewers.some(x=>!x.characterId||!Number.isFinite(x.interviewerToApplicantAffinity)||x.interviewerToApplicantAffinity< -100||x.interviewerToApplicantAffinity>100))throw new Error('PLAYER_JOB_INTERVIEW_THRESHOLD_INTERVIEWER_SET_INVALID');
  if(!Number.isInteger(professionMatchScore)||professionMatchScore<0||professionMatchScore>100)throw new Error('PLAYER_JOB_INTERVIEW_THRESHOLD_PROFESSION_SCORE_INVALID');
  const considered=[...interviewers].sort((a,b)=>b.interviewerToApplicantAffinity-a.interviewerToApplicantAffinity||a.characterId.localeCompare(b.characterId)).slice(0,interviewers.length===3?2:interviewers.length);
  const average=considered.reduce((sum,row)=>sum+row.interviewerToApplicantAffinity,0)/considered.length;
  const relationshipDirectThresholdMet=considered.every(row=>row.interviewerToApplicantAffinity>=50);
  const professionDirectThresholdMet=professionMatchScore>=70;
  // Affinity is a signed -100..100 relationship value; map it linearly to
  // the same 0..100 scale as profession fit before combining the two domains.
  const normalizedRelationshipScore=Math.round(Math.max(0,Math.min(100,(average+100)/2)));
  const compositeScore=Math.round((normalizedRelationshipScore+professionMatchScore)/2);
  // PRE-10 explicitly allows a relationship in the 30s plus a profession fit
  // in the 50s to pass when their combined evidence is sufficient. A threshold
  // of 60 makes that compensatory branch reachable while preserving both direct
  // gates (affinity >= 50 or profession fit >= 70) above.
  const compositeThreshold=60;
  const signal=relationshipDirectThresholdMet||professionDirectThresholdMet?'direct-threshold'
    :compositeScore>=compositeThreshold?'composite-threshold':'below-preview-threshold';
  return {ruleVersion:'pre10-interview-threshold-preview-v1',finalOutcome:false,consideredInterviewerIds:considered.map(x=>x.characterId),
    averageInterviewerToApplicantAffinity:Math.round(average*100)/100,relationshipDirectThresholdMet,professionDirectThresholdMet,normalizedRelationshipScore,
    professionMatchScore,compositeScore,compositeThreshold,signal};
}
export function calculatePlayerJobInterviewStrategyQualityScoreV1(review:PlayerJobInterviewStrategyTextAssessmentV1):{strategyQualityScore:number;branchQualityScore:number|null}{
  const interviewerAverage=review.interviewerReviews.reduce((sum,row)=>sum+row.targetingScore,0)/review.interviewerReviews.length;
  const o=review.overall;
  const strategyQualityScore=Math.round((o.logicScore+o.causalScore+o.jobAlignmentScore+o.targetSpecificityScore+interviewerAverage)/5);
  const branchScores=[review.itemOfferReview?.relevanceScore,review.cashOfferReview?.purposeFitScore,review.affectionOfferReview?.coherenceScore].filter((n):n is number=>typeof n==='number');
  return {strategyQualityScore,branchQualityScore:branchScores.length?Math.round(branchScores.reduce((a,b)=>a+b,0)/branchScores.length):null};
}
