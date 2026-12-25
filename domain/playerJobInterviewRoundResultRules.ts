import { assertWorldTextAllowed } from './worldContentPolicy';
export interface PlayerJobInterviewRoundThoughtContextV1 {
 schemaVersion:1; applicationId:string; roundNumber:1|2|3|4|5|6|7; sceneSegmentId:string; sceneText:string;
 factionName:string; mode:'story'|'erotic';
 jobs:Array<{jobOpeningId:string;title:string;description:string;department?:string;businessDomain?:string}>;
 applicant:{characterId:string;name:string;description:string;personalityTraitsText:string;motivation:string};
 interviewers:Array<{characterId:string;name:string;gender:'男性'|'女性';interviewRole:string;departmentPerspective:string;
  description:string;personalityTraitsText:string;motivation:string;preferencesText:string}>;
}
export interface PlayerJobInterviewRoundThoughtHypothesisV1 {
 characterId:string;kind:'AI_HYPOTHESIS';hypothesisText:string;evidenceQuotes:string[];
 epistemicNotice:'non-authoritative-fictional-hypothesis';
}
export interface PlayerJobInterviewRoundThoughtSetV1 {
 schemaVersion:1;applicationId:string;roundNumber:1|2|3|4|5|6|7;sceneSegmentId:string;
 thoughts:PlayerJobInterviewRoundThoughtHypothesisV1[];
}
function isRecord(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
function keys(v:Record<string,unknown>,allowed:readonly string[],label:string):void{
 if(Object.keys(v).some(k=>!allowed.includes(k)))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_UNKNOWN_FIELD:'+label);
}
function text(v:unknown,label:string,max:number,required=true):string{
 if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_TEXT_INVALID:'+label);
 const t=v.trim();if(t)assertWorldTextAllowed(t,label);return t;
}
function round(v:unknown):1|2|3|4|5|6|7{
 if(!Number.isInteger(v)||Number(v)<1||Number(v)>7)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_ROUND_INVALID');
 return Number(v) as 1|2|3|4|5|6|7;
}
export function validatePlayerJobInterviewRoundThoughtContextV1(value:unknown):PlayerJobInterviewRoundThoughtContextV1{
 if(!isRecord(value))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_CONTEXT_INVALID');
 keys(value,['schemaVersion','applicationId','roundNumber','sceneSegmentId','sceneText','factionName','mode','jobs','applicant','interviewers'],'context');
 if(value.schemaVersion!==1||(value.mode!=='story'&&value.mode!=='erotic'))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_CONTEXT_VERSION_OR_MODE_INVALID');
 const applicationId=text(value.applicationId,'申请 ID',180),sceneSegmentId=text(value.sceneSegmentId,'场景 ID',256);
 const sceneText=text(value.sceneText,'已存档面试场景正文',30000);
 if(!isRecord(value.applicant))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_APPLICANT_INVALID');
 keys(value.applicant,['characterId','name','description','personalityTraitsText','motivation'],'applicant');
 const applicant={characterId:text(value.applicant.characterId,'应聘者 CharacterId',180),name:text(value.applicant.name,'应聘者姓名',50),
  description:text(value.applicant.description,'应聘者简介',1200,false),personalityTraitsText:text(value.applicant.personalityTraitsText,'应聘者性格',1200,false),
  motivation:text(value.applicant.motivation,'应聘者动机',600,false)};
 if(!Array.isArray(value.jobs)||value.jobs.length<1||value.jobs.length>8)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_JOB_SET_INVALID');
 const jobs=value.jobs.map((x,i)=>{
  if(!isRecord(x))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_JOB_INVALID:'+i);
  keys(x,['jobOpeningId','title','description','department','businessDomain'],'job');
  return {jobOpeningId:text(x.jobOpeningId,'岗位 ID',160),title:text(x.title,'岗位名称',100),
   description:text(x.description,'岗位说明',1200,false),
   ...(x.department!==undefined?{department:text(x.department,'岗位部门',80,false)}:{}),
   ...(x.businessDomain!==undefined?{businessDomain:text(x.businessDomain,'岗位领域',100,false)}:{})};
 });
 if(new Set(jobs.map(x=>x.jobOpeningId)).size!==jobs.length)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_JOB_DUPLICATE');
 if(!Array.isArray(value.interviewers)||value.interviewers.length<1||value.interviewers.length>3)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_INTERVIEWER_SET_INVALID');
 const interviewers=value.interviewers.map((x,i)=>{
  if(!isRecord(x))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_INTERVIEWER_INVALID:'+i);
  keys(x,['characterId','name','gender','interviewRole','departmentPerspective','description','personalityTraitsText','motivation','preferencesText'],'interviewer');
  if(x.gender!=='男性'&&x.gender!=='女性')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_INTERVIEWER_GENDER_INVALID');
  return {characterId:text(x.characterId,'面试官 CharacterId',180),name:text(x.name,'面试官姓名',50),gender:x.gender as '男性'|'女性',
   interviewRole:text(x.interviewRole,'面试官角色',80),departmentPerspective:text(x.departmentPerspective,'面试官部门视角',100),
   description:text(x.description,'面试官简介',1200,false),personalityTraitsText:text(x.personalityTraitsText,'面试官性格',1200,false),
   motivation:text(x.motivation,'面试官动机',600,false),preferencesText:text(x.preferencesText,'面试官偏好',1000,false)};
 });
 if(new Set(interviewers.map(x=>x.characterId)).size!==interviewers.length)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_INTERVIEWER_DUPLICATE');
 if(value.mode==='erotic'&&interviewers.some(x=>x.gender!=='女性'))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_EROTIC_TARGET_SCOPE_INVALID');
 return {schemaVersion:1,applicationId,roundNumber:round(value.roundNumber),sceneSegmentId,sceneText,
  factionName:text(value.factionName,'组织名称',100),mode:value.mode,jobs,applicant,interviewers};
}
export function validatePlayerJobInterviewRoundThoughtSetV1(value:unknown,contextInput:PlayerJobInterviewRoundThoughtContextV1):PlayerJobInterviewRoundThoughtSetV1{
 const context=validatePlayerJobInterviewRoundThoughtContextV1(contextInput);
 if(!isRecord(value))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_RESPONSE_INVALID');
 keys(value,['schemaVersion','applicationId','roundNumber','sceneSegmentId','thoughts'],'response');
 if(value.schemaVersion!==1||value.applicationId!==context.applicationId||value.roundNumber!==context.roundNumber||value.sceneSegmentId!==context.sceneSegmentId)
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_RESPONSE_SCOPE_MISMATCH');
 if(!Array.isArray(value.thoughts)||value.thoughts.length!==context.interviewers.length)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_THOUGHT_SET_INVALID');
 const seen=new Set<string>();
 const thoughts=value.thoughts.map((x,i)=>{
  if(!isRecord(x))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_THOUGHT_INVALID:'+i);
  keys(x,['characterId','kind','hypothesisText','evidenceQuotes','epistemicNotice'],'thought');
  const characterId=text(x.characterId,'心声角色 ID',180);
  if(x.kind!=='AI_HYPOTHESIS'||x.epistemicNotice!=='non-authoritative-fictional-hypothesis')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_THOUGHT_KIND_INVALID');
  if(seen.has(characterId)||!context.interviewers.some(row=>row.characterId===characterId))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_THOUGHT_CHARACTER_SCOPE_INVALID');
  seen.add(characterId);
  const hypothesisText=text(x.hypothesisText,'模拟心声',1000);
  if(!Array.isArray(x.evidenceQuotes)||x.evidenceQuotes.length<1||x.evidenceQuotes.length>3)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_EVIDENCE_INVALID');
  const evidenceQuotes=x.evidenceQuotes.map((q,j)=>{const quote=text(q,'场景证据引用['+j+']',180);
   if(quote.length<4||!context.sceneText.includes(quote))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_EVIDENCE_UNGROUNDED');return quote;});
  return {characterId,kind:'AI_HYPOTHESIS' as const,hypothesisText,evidenceQuotes,epistemicNotice:'non-authoritative-fictional-hypothesis' as const};
 });
 if(context.interviewers.some(x=>!seen.has(x.characterId)))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_THOUGHT_MISSING');
 return {schemaVersion:1,applicationId:context.applicationId,roundNumber:context.roundNumber,sceneSegmentId:context.sceneSegmentId,thoughts};
}
