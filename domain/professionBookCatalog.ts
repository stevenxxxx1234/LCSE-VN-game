import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import {
  type ProfessionResourceDefinitionBaseV1, type ProfessionResourceLibraryStateV1,
  createProfessionResourceDefinitionsV1, updateProfessionResourceDefinitionV1, duplicateProfessionResourceDefinitionV1,
  activateProfessionResourceDefinitionV1, retireProfessionResourceDefinitionV1,
  validateProfessionResourceDefinitionBaseV1, validateProfessionResourceLibraryStateV1,
  resolveCurrentProfessionResourceCatalogV1, filterProfessionResourceCatalogV1,
} from './professionResourceCatalogCore';
export type ProfessionBookKindV1 = 'textbook' | 'technical-manual' | 'reference-work' | 'casebook';
export interface ProfessionBookContentSectionV1 { sectionId: string; title: string; summary: string; }
export interface ProfessionBookDefinitionV1 extends ProfessionResourceDefinitionBaseV1 {
  bookKind: ProfessionBookKindV1; contentSections: ProfessionBookContentSectionV1[];
  learningObjectives: string[]; readingWorldHours: number;
}
export type ProfessionBookLibraryStateV1 = ProfessionResourceLibraryStateV1<ProfessionBookDefinitionV1>;
export const PROFESSION_BOOK_LIBRARY_SCHEMA_VERSION_V1 = 1 as const;
export const MAX_PROFESSION_BOOK_BULK_CREATE_V1 = 100;
export const PROFESSION_BOOK_CATALOG_VERSION_V1 = 1 as const;
const PREFIX='PROFESSION_BOOK',REGISTRATION='bookIds' as const;
const LOCKED=['professionDefinitionId','professionDefinitionVersion','careerTrack','bookKind','minimumCareerGrade','supportedSkillNodeIds','requiredQualificationIds','requiredCourseIds'] as const;
const KINDS=new Set<ProfessionBookKindV1>(['textbook','technical-manual','reference-work','casebook']);
const ID=/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
export function createEmptyProfessionBookLibraryStateV1(): ProfessionBookLibraryStateV1 { return {schemaVersion:1,revision:0,records:[]}; }
export function validateProfessionBookDefinitionV1(definition:ProfessionBookDefinitionV1,profession:ProfessionDefinitionV1):string[]{
  const errors=validateProfessionResourceDefinitionBaseV1(definition,profession,REGISTRATION,PREFIX,LOCKED);
  if(!KINDS.has(definition.bookKind))errors.push(PREFIX+':KIND');
  if(!Array.isArray(definition.contentSections)||definition.contentSections.length<1||definition.contentSections.length>80)errors.push(PREFIX+':CONTENT_SECTIONS');
  else {const seen=new Set<string>();for(const section of definition.contentSections){
    if(!section||!ID.test(section.sectionId||'')||seen.has(section.sectionId)||typeof section.title!=='string'||!section.title.trim()||typeof section.summary!=='string'||!section.summary.trim())errors.push(PREFIX+':CONTENT_SECTION_INVALID');
    if(section?.sectionId)seen.add(section.sectionId);
  }}
  if(!Array.isArray(definition.learningObjectives)||definition.learningObjectives.length<1||definition.learningObjectives.length>40||definition.learningObjectives.some(x=>typeof x!=='string'||!x.trim()))errors.push(PREFIX+':LEARNING_OBJECTIVES');
  if(!Number.isSafeInteger(definition.readingWorldHours)||definition.readingWorldHours<1||definition.readingWorldHours>1_000_000)errors.push(PREFIX+':READING_DURATION');
  return [...new Set(errors)];
}
const validator=(d:ProfessionBookDefinitionV1,p:ProfessionDefinitionV1)=>validateProfessionBookDefinitionV1(d,p);
export function validateProfessionBookLibraryStateV1(state:ProfessionBookLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1):string[]{return validateProfessionResourceLibraryStateV1(state,professions,REGISTRATION,PREFIX,validator);}
export function resolveCurrentProfessionBookCatalogV1(state:ProfessionBookLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,options:{includeRetired?:boolean}={}):ProfessionBookDefinitionV1[]{return resolveCurrentProfessionResourceCatalogV1(state,professions,REGISTRATION,PREFIX,validator,options);}
export function filterProfessionBookCatalogV1(state:ProfessionBookLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,filter:{professionDefinitionId?:string;lifecycle?:ProfessionBookDefinitionV1['lifecycle'];tag?:string}={}):ProfessionBookDefinitionV1[]{return filterProfessionResourceCatalogV1(resolveCurrentProfessionBookCatalogV1(state,professions,{includeRetired:true}),filter);}
export function createProfessionBookDefinitionsBulkV1(state:ProfessionBookLibraryStateV1,professions:ProfessionDefinitionLibraryStateV1,input:{definitions:readonly ProfessionBookDefinitionV1[];source:'manual'|'ai';createdAtWorldHours:number}):ProfessionBookLibraryStateV1{return createProfessionResourceDefinitionsV1(state,professions,input,REGISTRATION,PREFIX,validator);}
export function updateProfessionBookDefinitionV1(input:{state:ProfessionBookLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;definitionId:string;expectedVersion:number;candidate:ProfessionBookDefinitionV1;source:'manual'|'ai';updatedAtWorldHours:number}):ProfessionBookLibraryStateV1{return updateProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
export function duplicateProfessionBookDefinitionV1(input:{state:ProfessionBookLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;sourceDefinitionId:string;candidate:ProfessionBookDefinitionV1;source:'manual'|'ai';createdAtWorldHours:number}):ProfessionBookLibraryStateV1{return duplicateProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
export function activateProfessionBookDefinitionV1(input:{state:ProfessionBookLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;definitionId:string;expectedVersion:number;activatedAtWorldHours:number}):ProfessionBookLibraryStateV1{return activateProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
export function retireProfessionBookDefinitionV1(input:{state:ProfessionBookLibraryStateV1;professions:ProfessionDefinitionLibraryStateV1;definitionId:string;expectedVersion:number;retiredAtWorldHours:number}):ProfessionBookLibraryStateV1{return retireProfessionResourceDefinitionV1({...input,registrationField:REGISTRATION,prefix:PREFIX,validateDefinition:validator});}
