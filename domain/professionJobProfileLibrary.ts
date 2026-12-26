import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import { resolveCurrentProfessionDefinitionCatalogV1 } from './professionDefinitionLibrary';
import { resolveProfessionDefinitionSnapshotForJobProfileV1, validateProfessionJobProfileDefinitionV1, validateProfessionJobProfileAiProposalV1 } from './professionJobProfileRules';
import type { ProfessionJobProfileDefinitionV1 } from './professionJobProfileRules';
import type { FactionJobOpening } from './v215ModelExtensions';

export const PROFESSION_JOB_PROFILE_LIBRARY_SCHEMA_VERSION_V1 = 1 as const;
export const MAX_PROFESSION_JOB_PROFILE_BULK_CREATE_V1 = 100;
export type ProfessionJobProfileLibraryChangeKindV1 = 'create' | 'duplicate' | 'update' | 'activate' | 'retire';
export interface ProfessionJobProfileVacancyActivationEvidenceV1 {
  factionId: string; openingId: string; profileId: string;
  sourceProfileVersion: number; activatedProfileVersion: number;
  vacancyProfileId: string; vacancyProfileVersion: number;
  openingSnapshotFingerprint: string; activatedByCharacterId: string;
  activatedAtWorldHours: number;
}
export interface ProfessionJobProfileVacancyActivationInputV1 {
  profileId: string; expectedVersion: number; factionId: string; openingId: string;
  opening: FactionJobOpening; openingSnapshotFingerprint: string;
  activatedByCharacterId: string; activatedAtWorldHours: number;
}
export interface ProfessionJobProfileLibraryVersionRecordV1 {
 schemaVersion: 1; recordId: string; changeKind: ProfessionJobProfileLibraryChangeKindV1;
 createdAtWorldHours: number; definition: ProfessionJobProfileDefinitionV1;
 activationEvidence?: ProfessionJobProfileVacancyActivationEvidenceV1;
}
export interface ProfessionJobProfileLibraryStateV1 { schemaVersion: 1; revision: number; records: ProfessionJobProfileLibraryVersionRecordV1[]; }
export interface ProfessionJobProfileLibraryFilterV1 {
 professionDefinitionId?: string; careerTrack?: ProfessionJobProfileDefinitionV1['careerTrack'];
 minimumCareerGrade?: number; lifecycle?: ProfessionJobProfileDefinitionV1['lifecycle']; tag?: string; includeRetired?: boolean;
}
export interface ProfessionJobProfileCreateInputV1 { definition: ProfessionJobProfileDefinitionV1; source: 'manual' | 'ai'; createdAtWorldHours: number; }
export interface ProfessionJobProfileBulkCreateInputV1 { definitions: readonly ProfessionJobProfileDefinitionV1[]; source: 'manual' | 'ai'; createdAtWorldHours: number; }
const ID=/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
/** Stable eight-hex snapshot fingerprint used to pin one exact saved vacancy during activation. */
export function fingerprintProfessionJobOpeningSnapshotV1(opening: FactionJobOpening): string {
 const input=JSON.stringify(opening) ?? 'null';
 let hash=2166136261;
 for(let index=0;index<input.length;index+=1){hash^=input.charCodeAt(index);hash=Math.imul(hash,16777619);}
 return (hash>>>0).toString(16).padStart(8,'0');
}
const RECORD=/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}@[1-9]\d*$/u;
const clone=<T,>(x:T):T=>structuredClone(x);
const rid=(d:ProfessionJobProfileDefinitionV1)=>d.id+'@'+d.definitionVersion;
function currentRows(rows:readonly ProfessionJobProfileLibraryVersionRecordV1[]):ProfessionJobProfileDefinitionV1[]{
 const latest=new Map<string,ProfessionJobProfileLibraryVersionRecordV1>();
 for(const row of rows){const prior=latest.get(row.definition.id);if(!prior||prior.definition.definitionVersion<row.definition.definitionVersion)latest.set(row.definition.id,row);}
 return [...latest.values()].map(x=>clone(x.definition)).sort((a,b)=>a.id.localeCompare(b.id));
}
function snapshot(professions:ProfessionDefinitionLibraryStateV1,d:ProfessionJobProfileDefinitionV1){
 return resolveProfessionDefinitionSnapshotForJobProfileV1(professions,d.professionDefinitionId,d.professionDefinitionVersion);
}
function sameProfileContentExceptVersionAndLifecycle(left:ProfessionJobProfileDefinitionV1,right:ProfessionJobProfileDefinitionV1):boolean{
 const normalize=(value:ProfessionJobProfileDefinitionV1)=>({...value,definitionVersion:0,lifecycle:'draft' as const});
 return JSON.stringify(normalize(left))===JSON.stringify(normalize(right));
}
function validateActivationEvidence(row:ProfessionJobProfileLibraryVersionRecordV1):boolean{
 const evidence=row.activationEvidence,definition=row.definition;
 return !!evidence&&ID.test(evidence.factionId||'')&&ID.test(evidence.openingId||'')&&ID.test(evidence.profileId||'')
  &&evidence.profileId===definition.id
  &&Number.isSafeInteger(evidence.sourceProfileVersion)&&evidence.sourceProfileVersion>=1
  &&evidence.sourceProfileVersion+1===definition.definitionVersion
  &&evidence.activatedProfileVersion===definition.definitionVersion
  &&evidence.vacancyProfileId===definition.id&&evidence.vacancyProfileVersion===evidence.sourceProfileVersion
  &&/^[0-9a-f]{8}$/u.test(evidence.openingSnapshotFingerprint||'')
  &&ID.test(evidence.activatedByCharacterId||'')
  &&Number.isFinite(evidence.activatedAtWorldHours)&&evidence.activatedAtWorldHours>=0
  &&evidence.activatedAtWorldHours===row.createdAtWorldHours&&definition.lifecycle==='active';
}
export function createEmptyProfessionJobProfileLibraryStateV1():ProfessionJobProfileLibraryStateV1{
 return {schemaVersion:1,revision:0,records:[]};
}
export function validateProfessionJobProfileLibraryStateV1(
 state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,
):string[]{
 const errors:string[]=[];
 if(!state||typeof state!=='object'||Array.isArray(state))return ['PROFESSION_JOB_PROFILE_LIBRARY:STATE_INVALID'];
 if(!professions||!Array.isArray(professions.records))return ['PROFESSION_JOB_PROFILE_LIBRARY:PROFESSION_LIBRARY_INVALID'];
 if(state.schemaVersion!==1)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:SCHEMA');
 if(!Number.isSafeInteger(state.revision)||state.revision<0)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:REVISION');
 if(!Array.isArray(state.records))return [...errors,'PROFESSION_JOB_PROFILE_LIBRARY:RECORDS'];
 const recordIds=new Set<string>(),groups=new Map<string,ProfessionJobProfileLibraryVersionRecordV1[]>();
 for(const row of state.records){
  if(!row||typeof row!=='object'||!row.definition||typeof row.definition!=='object'){errors.push('PROFESSION_JOB_PROFILE_LIBRARY:RECORD_INVALID');continue;}
  const d=row.definition,expected=rid(d);
  if(row.schemaVersion!==1)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:RECORD_SCHEMA');
  if(row.recordId!==expected||!RECORD.test(row.recordId||''))errors.push('PROFESSION_JOB_PROFILE_LIBRARY:RECORD_ID');
  if(!['create','duplicate','update','activate','retire'].includes(row.changeKind))errors.push('PROFESSION_JOB_PROFILE_LIBRARY:CHANGE_KIND');
  if(!Number.isFinite(row.createdAtWorldHours)||row.createdAtWorldHours<0)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:CREATED_AT');
  if(row.changeKind==='activate'?!validateActivationEvidence(row):row.activationEvidence!==undefined)
    errors.push('PROFESSION_JOB_PROFILE_LIBRARY:ACTIVATION_EVIDENCE');
  if(recordIds.has(row.recordId))errors.push('PROFESSION_JOB_PROFILE_LIBRARY:DUPLICATE_RECORD:'+row.recordId);
  recordIds.add(row.recordId);
  const owner=snapshot(professions,d);
  if(!owner)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:PROFESSION_SNAPSHOT_MISSING:'+d.professionDefinitionId+'@'+d.professionDefinitionVersion);
  else errors.push(...validateProfessionJobProfileDefinitionV1(d,owner).map(e=>d.id+'@'+d.definitionVersion+':'+e));
  const versions=groups.get(d.id)||[];versions.push(row);groups.set(d.id,versions);
 }
 for(const [id,rows] of groups){
  const ordered=rows.slice().sort((a,b)=>a.definition.definitionVersion-b.definition.definitionVersion);
  if(ordered[0]?.definition.definitionVersion!==1)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:HISTORY_START:'+id);
  ordered.forEach((row,index)=>{
   if(row.definition.definitionVersion!==index+1)errors.push('PROFESSION_JOB_PROFILE_LIBRARY:HISTORY_GAP:'+id);
   if(index===0){
    if(!['create','duplicate'].includes(row.changeKind))errors.push('PROFESSION_JOB_PROFILE_LIBRARY:INITIAL_CHANGE:'+id);
    if(!['draft','proposed'].includes(row.definition.lifecycle))errors.push('PROFESSION_JOB_PROFILE_LIBRARY:INITIAL_LIFECYCLE:'+id);
    return;
   }
   const prior=ordered[index-1];
   if(row.changeKind==='activate'){
    if(!['draft','proposed'].includes(prior.definition.lifecycle)||row.definition.lifecycle!=='active'
      ||!sameProfileContentExceptVersionAndLifecycle(prior.definition,row.definition)
      ||row.activationEvidence?.sourceProfileVersion!==prior.definition.definitionVersion
      ||row.activationEvidence?.vacancyProfileVersion!==prior.definition.definitionVersion)
      errors.push('PROFESSION_JOB_PROFILE_LIBRARY:INVALID_ACTIVATION_TRANSITION:'+id);
   }else if(row.changeKind==='update'){
    if(prior.definition.lifecycle==='active'||row.definition.lifecycle!==prior.definition.lifecycle)
      errors.push('PROFESSION_JOB_PROFILE_LIBRARY:UPDATE_LIFECYCLE_TRANSITION:'+id);
   }else if(row.changeKind==='retire'){
    if(prior.definition.lifecycle==='retired'||row.definition.lifecycle!=='retired')
      errors.push('PROFESSION_JOB_PROFILE_LIBRARY:RETIRE_LIFECYCLE_TRANSITION:'+id);
   }else errors.push('PROFESSION_JOB_PROFILE_LIBRARY:FOLLOWUP_CHANGE_KIND:'+id);
  });
 }
 return [...new Set(errors)];
}
function assertState(state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1){
 const errors=validateProfessionJobProfileLibraryStateV1(state,professions);
 if(errors.length)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:STATE_INVALID:'+errors.join('|'));
}
function hour(value:number){if(!Number.isFinite(value)||value<0)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:WORLD_HOUR_INVALID');}
function record(d:ProfessionJobProfileDefinitionV1,changeKind:ProfessionJobProfileLibraryChangeKindV1,time:number,
 activationEvidence?:ProfessionJobProfileVacancyActivationEvidenceV1):ProfessionJobProfileLibraryVersionRecordV1{
 return {schemaVersion:1,recordId:rid(d),changeKind,createdAtWorldHours:time,definition:clone(d),
  ...(activationEvidence?{activationEvidence:clone(activationEvidence)}:{})};
}
function assertNew(d:ProfessionJobProfileDefinitionV1,source:'manual'|'ai',professions:ProfessionDefinitionLibraryStateV1){
 if(!d||d.definitionVersion!==1||!['draft','proposed'].includes(d.lifecycle))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:CREATE_LIFECYCLE');
 const sourceKind=source==='ai'?'ai-proposal':'player-authored';
 if(d.provenance?.sourceKind!==sourceKind)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:PROVENANCE');
 if(source==='ai'&&d.lifecycle!=='proposed')throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:AI_PROPOSED_ONLY');
 const owner=snapshot(professions,d);if(!owner)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:PROFESSION_NOT_FOUND');
 const errors=validateProfessionJobProfileDefinitionV1(d,owner);
 if(errors.length)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:DEFINITION_INVALID:'+errors.join('|'));
}
function append(state:ProfessionJobProfileLibraryStateV1,additions:readonly ProfessionJobProfileLibraryVersionRecordV1[],professions:ProfessionDefinitionLibraryStateV1){
 const next={schemaVersion:1 as const,revision:state.revision+1,records:[...state.records.map(clone),...additions.map(clone)]};
 assertState(next,professions);return next;
}
export function resolveCurrentProfessionJobProfileCatalogV1(
 state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,options:{includeRetired?:boolean}={},
):ProfessionJobProfileDefinitionV1[]{
 assertState(state,professions);
 return currentRows(state.records).filter(x=>options.includeRetired===true||x.lifecycle!=='retired').map(clone);
}
export function filterProfessionJobProfileCatalogV1(
 state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,filter:ProfessionJobProfileLibraryFilterV1={},
):ProfessionJobProfileDefinitionV1[]{
 return resolveCurrentProfessionJobProfileCatalogV1(state,professions,{includeRetired:filter.includeRetired})
  .filter(x=>!filter.professionDefinitionId||x.professionDefinitionId===filter.professionDefinitionId)
  .filter(x=>!filter.careerTrack||x.careerTrack===filter.careerTrack)
  .filter(x=>filter.minimumCareerGrade===undefined||x.minimumCareerGrade>=filter.minimumCareerGrade)
  .filter(x=>!filter.lifecycle||x.lifecycle===filter.lifecycle)
  .filter(x=>!filter.tag||x.tags.includes(filter.tag));
}
export function createProfessionJobProfileDefinitionV1(
 state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,input:ProfessionJobProfileCreateInputV1,
):ProfessionJobProfileLibraryStateV1{
 hour(input.createdAtWorldHours);assertState(clone(state),professions);assertNew(input.definition,input.source,professions);
 if(currentRows(state.records).some(x=>x.id===input.definition.id))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:ID_EXISTS');
 return append(state,[record(input.definition,'create',input.createdAtWorldHours)],professions);
}
export function createProfessionJobProfileDefinitionsBulkV1(
 state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,input:ProfessionJobProfileBulkCreateInputV1,
):ProfessionJobProfileLibraryStateV1{
 hour(input.createdAtWorldHours);assertState(clone(state),professions);
 if(!Array.isArray(input.definitions)||input.definitions.length<1||input.definitions.length>MAX_PROFESSION_JOB_PROFILE_BULK_CREATE_V1)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:BULK_SIZE_INVALID');
 const current=new Set(currentRows(state.records).map(x=>x.id)),batch=new Set<string>();
 for(const d of input.definitions){assertNew(d,input.source,professions);if(current.has(d.id)||batch.has(d.id))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:BULK_DUPLICATE_ID:'+d.id);batch.add(d.id);}
 return append(state,input.definitions.map(d=>record(d,'create',input.createdAtWorldHours)),professions);
}
export function updateProfessionJobProfileDefinitionV1(input:{
 state:ProfessionJobProfileLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;profileId:string;
 expectedVersion:number;candidate:ProfessionJobProfileDefinitionV1;source:'manual'|'ai';updatedAtWorldHours:number;
}):ProfessionJobProfileLibraryStateV1{
 hour(input.updatedAtWorldHours);assertState(clone(input.state),input.professions);
 const current=currentRows(input.state.records).find(x=>x.id===input.profileId);
 if(!current||current.definitionVersion!==input.expectedVersion)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VERSION_CONFLICT');
 if(input.candidate.id!==current.id||input.candidate.definitionVersion!==current.definitionVersion+1)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:IDENTITY_OR_VERSION_INVALID');
 if(current.lifecycle==='active')throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:ACTIVE_PROFILE_IMMUTABLE');
 if(input.candidate.lifecycle!==current.lifecycle)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:LIFECYCLE_CHANGE_REQUIRES_EXPLICIT_TRANSITION');
 const owner=snapshot(input.professions,current);if(!owner)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:PROFESSION_NOT_FOUND');
 if(input.source==='ai'){
  const errors=validateProfessionJobProfileAiProposalV1({current,candidate:input.candidate});
  if(errors.length)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:AI_PROPOSAL_REJECTED:'+errors.join('|'));
 }
 const errors=validateProfessionJobProfileDefinitionV1(input.candidate,owner);
 if(errors.length)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:DEFINITION_INVALID:'+errors.join('|'));
 return append(input.state,[record(input.candidate,'update',input.updatedAtWorldHours)],input.professions);
}
export function duplicateProfessionJobProfileDefinitionV1(input:{
 state:ProfessionJobProfileLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;sourceProfileId:string;
 newProfileId:string;newDisplayName:string;createdAtWorldHours:number;
}):ProfessionJobProfileLibraryStateV1{
 hour(input.createdAtWorldHours);assertState(clone(input.state),input.professions);
 if(!ID.test(input.newProfileId||''))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:DUPLICATE_ID_INVALID');
 if(!input.newDisplayName?.trim())throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:DUPLICATE_NAME_REQUIRED');
 const current=currentRows(input.state.records).find(x=>x.id===input.sourceProfileId);
 if(!current)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:DUPLICATE_SOURCE_NOT_FOUND');
 if(currentRows(input.state.records).some(x=>x.id===input.newProfileId))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:ID_EXISTS');
 const candidate={...clone(current),id:input.newProfileId,definitionVersion:1,displayName:input.newDisplayName.trim(),
  lifecycle:'draft' as const,provenance:{sourceKind:'player-authored' as const,sourceId:input.newProfileId,catalogVersion:1 as const}};
 assertNew(candidate,'manual',input.professions);
 return append(input.state,[record(candidate,'duplicate',input.createdAtWorldHours)],input.professions);
}
export function activateProfessionJobProfileForVacancyV1(
 state:ProfessionJobProfileLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,
 input:ProfessionJobProfileVacancyActivationInputV1,
):ProfessionJobProfileLibraryStateV1{
 hour(input.activatedAtWorldHours);assertState(clone(state),professions);
 if(!ID.test(input.profileId||'')||!ID.test(input.factionId||'')||!ID.test(input.openingId||'')
  ||!ID.test(input.activatedByCharacterId||'')||!/^[0-9a-f]{8}$/u.test(input.openingSnapshotFingerprint||'')
  ||!input.opening||typeof input.opening!=='object'
  ||!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<1)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VACANCY_ACTIVATION_INPUT_INVALID');
 const current=currentRows(state.records).find(row=>row.id===input.profileId);
 if(!current||current.definitionVersion!==input.expectedVersion)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VERSION_CONFLICT');
 if(!['draft','proposed'].includes(current.lifecycle))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:ACTIVATION_REQUIRES_DRAFT_OR_PROPOSED');
 const opening=input.opening;
 if(opening.id!==input.openingId||opening.professionJobProfileId!==current.id
  ||opening.professionJobProfileVersion!==current.definitionVersion)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VACANCY_EXACT_PROFILE_BINDING_REQUIRED');
 if(opening.active!==true)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VACANCY_NOT_ACTIVE');
 if(!Number.isSafeInteger(opening.openingsRemaining)||opening.openingsRemaining<=0)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VACANCY_NO_REMAINING_CAPACITY');
 const requiredCategory=current.careerTrack==='life'?'life_profession':'cultivation_profession';
 if(opening.requiredSkillCategory!==requiredCategory)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VACANCY_CAREER_TRACK_MISMATCH');
 if(fingerprintProfessionJobOpeningSnapshotV1(opening)!==input.openingSnapshotFingerprint)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VACANCY_SNAPSHOT_FINGERPRINT_MISMATCH');
 const owner=snapshot(professions,current);
 if(!owner)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:PROFESSION_NOT_FOUND');
 const currentOwner=resolveCurrentProfessionDefinitionCatalogV1(professions,{includeRetired:true})
  .find(row=>row.id===current.professionDefinitionId);
 if(!currentOwner||currentOwner.lifecycle==='retired'||currentOwner.definitionVersion!==current.professionDefinitionVersion)
  throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:PROFESSION_SNAPSHOT_NOT_CURRENT');
 if(!owner.jobProfileIds.includes(current.id))throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:PROFILE_NOT_REGISTERED_BY_PROFESSION');
 const errors=validateProfessionJobProfileDefinitionV1(current,owner);
 if(errors.length)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:DEFINITION_INVALID:'+errors.join('|'));
 const activatedVersion=current.definitionVersion+1;
 const candidate:ProfessionJobProfileDefinitionV1={...clone(current),definitionVersion:activatedVersion,lifecycle:'active'};
 const evidence:ProfessionJobProfileVacancyActivationEvidenceV1={
  factionId:input.factionId,openingId:input.openingId,profileId:current.id,
  sourceProfileVersion:current.definitionVersion,activatedProfileVersion:activatedVersion,
  vacancyProfileId:current.id,vacancyProfileVersion:current.definitionVersion,
  openingSnapshotFingerprint:input.openingSnapshotFingerprint,
  activatedByCharacterId:input.activatedByCharacterId,activatedAtWorldHours:input.activatedAtWorldHours,
 };
 return append(state,[record(candidate,'activate',input.activatedAtWorldHours,evidence)],professions);
}

export function retireProfessionJobProfileDefinitionV1(input:{
 state:ProfessionJobProfileLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;profileId:string;
 expectedVersion:number;retiredAtWorldHours:number;
}):ProfessionJobProfileLibraryStateV1{
 hour(input.retiredAtWorldHours);assertState(clone(input.state),input.professions);
 const current=currentRows(input.state.records).find(x=>x.id===input.profileId);
 if(!current||current.definitionVersion!==input.expectedVersion)throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:VERSION_CONFLICT');
 if(current.lifecycle==='retired')throw new Error('PROFESSION_JOB_PROFILE_LIBRARY:ALREADY_RETIRED');
 const candidate={...clone(current),definitionVersion:current.definitionVersion+1,lifecycle:'retired' as const};
 return append(input.state,[record(candidate,'retire',input.retiredAtWorldHours)],input.professions);
}
