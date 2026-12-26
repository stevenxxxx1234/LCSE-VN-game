import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import {
  type ProfessionResourceDefinitionBaseV1, type ProfessionResourceLibraryStateV1,
  createProfessionResourceDefinitionsV1, updateProfessionResourceDefinitionV1, duplicateProfessionResourceDefinitionV1,
  activateProfessionResourceDefinitionV1, retireProfessionResourceDefinitionV1,
  validateProfessionResourceDefinitionBaseV1, validateProfessionResourceLibraryStateV1,
  resolveCurrentProfessionResourceCatalogV1, filterProfessionResourceCatalogV1,
} from './professionResourceCatalogCore';
export type ProfessionToolKindV1='hand-tool'|'instrument'|'workstation'|'software-tool'|'specialized-equipment';
export type ProfessionToolOperatingModeV1='manual'|'assisted'|'automated';
export interface ProfessionToolDefinitionV1 extends ProfessionResourceDefinitionBaseV1 {
  toolKind:ProfessionToolKindV1; operatingModes:ProfessionToolOperatingModeV1[];
  capabilities:string[]; useCases:string[]; safetyConstraints:string[];
}
export type ProfessionToolLibraryStateV1=ProfessionResourceLibraryStateV1<ProfessionToolDefinitionV1>;
export const PROFESSION_TOOL_LIBRARY_SCHEMA_VERSION_V1=1 as const;
export const MAX_PROFESSION_TOOL_BULK_CREATE_V1=100;
export const PROFESSION_TOOL_CATALOG_VERSION_V1=1 as const;
const PREFIX='PROFESSION_TOOL',REGISTRATION='toolIds' as const;
const LOCKED=['professionDefinitionId','professionDefinitionVersion','careerTrack','toolKind','minimumCareerGrade','supportedSkillNodeIds','requiredQualificationIds','requiredCourseIds'] as const;
const KINDS=new Set<ProfessionToolKindV1>(['hand-tool','instrument','workstation','software-tool','specialized-equipment']);
const MODES=new Set<ProfessionToolOperatingModeV1>(['manual','assisted','automated']);
export function createEmptyProfessionToolLibraryStateV1():ProfessionToolLibraryStateV1{return {schemaVersion:1,revision:0,records:[]};}
export function validateProfessionToolDefinitionV1(definition:ProfessionToolDefinitionV1,profession:ProfessionDefinitionV1):string[]{
  const errors=validateProfessionResourceDefinitionBaseV1(definition,profession,REGISTRATION,PREFIX,LOCKED);
  if(!KINDS.has(definition.toolKind))errors.push(PREFIX+':KIND');
  if(!Array.isArray(definition.operatingModes)||definition.operatingModes.length<1||definition.operatingModes.length>3||definition.operatingModes.some(x=>!MODES.has(x))||new Set(definition.operatingModes).size!==definition.operatingModes.length)errors.push(PREFIX+':OPERATING_MODES');
  if(!Array.isArray(definition.capabilities)||definition.capabilities.length<1||definition.capabilities.length>60||definition.capabilities.some(x=>typeof x!=='string'||!x.trim())||new Set(definition.capabilities).size!==definition.capabilities.length)errors.push(PREFIX+':CAPABILITIES');
  if(!Array.isArray(definition.useCases)||definition.useCases.length<1||definition.useCases.length>40||definition.useCases.some(x=>typeof x!=='string'||!x.trim()))errors.push(PREFIX+':USE_CASES');
  if(!Array.isArray(definition.safetyConstraints)||definition.safetyConstraints.length>30||definition.safetyConstraints.some(x=>typeof x!=='string'||!x.trim()))errors.push(PREFIX+':SAFETY_CONSTRAINTS');
  return [...new Set(errors)];
}
const validator=(d:ProfessionToolDefinitionV1,p:ProfessionDefinitionV1)=>validateProfessionToolDefinitionV1(d,p);
export function validateProfessionToolLibraryStateV1(state:ProfessionToolLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1):string[]{return validateProfessionResourceLibraryStateV1(state,professions,REGISTRATION,PREFIX,validator);}
export function resolveCurrentProfessionToolCatalogV1(state:ProfessionToolLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,options:{includeRetired?:boolean}={}):ProfessionToolDefinitionV1[]{return resolveCurrentProfessionResourceCatalogV1(state,professions,REGISTRATION,PREFIX,validator,options);}
export function filterProfessionToolCatalogV1(state:ProfessionToolLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,filter:{professionDefinitionId?:string;lifecycle?:ProfessionToolDefinitionV1['lifecycle'];tag?:string}={}):ProfessionToolDefinitionV1[]{return filterProfessionResourceCatalogV1(resolveCurrentProfessionToolCatalogV1(state,professions,{includeRetired:true}),filter);}
export function createProfessionToolDefinitionsBulkV1(state:ProfessionToolLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,input:{definitions:readonly ProfessionToolDefinitionV1[];source:'manual'|'ai';createdAtWorldHours:number}):ProfessionToolLibraryStateV1{return createProfessionResourceDefinitionsV1(state,professions,input,REGISTRATION,PREFIX,validator);}
export function updateProfessionToolDefinitionV1(input:{state:ProfessionToolLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;definitionId:string;expectedVersion:number;candidate:ProfessionToolDefinitionV1;source:'manual'|'ai';updatedAtWorldHours:number}):ProfessionToolLibraryStateV1{return updateProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
export function duplicateProfessionToolDefinitionV1(input:{state:ProfessionToolLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;sourceDefinitionId:string;candidate:ProfessionToolDefinitionV1;source:'manual'|'ai';createdAtWorldHours:number}):ProfessionToolLibraryStateV1{return duplicateProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
export function activateProfessionToolDefinitionV1(input:{state:ProfessionToolLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;definitionId:string;expectedVersion:number;activatedAtWorldHours:number}):ProfessionToolLibraryStateV1{return activateProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
export function retireProfessionToolDefinitionV1(input:{state:ProfessionToolLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;definitionId:string;expectedVersion:number;retiredAtWorldHours:number}):ProfessionToolLibraryStateV1{return retireProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
