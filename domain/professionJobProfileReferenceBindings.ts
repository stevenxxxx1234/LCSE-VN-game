import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import { createEmptyProfessionDefinitionLibraryStateV1, resolveCurrentProfessionDefinitionCatalogV1 } from './professionDefinitionLibrary';
import type { ProfessionQualificationLibraryStateV1 } from './professionQualificationLibrary';
import { createEmptyProfessionQualificationLibraryStateV1, resolveCurrentProfessionQualificationCatalogV1 } from './professionQualificationLibrary';
import type { ProfessionCourseLibraryStateV1 } from './professionCourseCatalog';
import { createEmptyProfessionCourseLibraryStateV1, resolveCurrentProfessionCourseCatalogV1 } from './professionCourseCatalog';
import type { ProfessionFacilityLibraryStateV1 } from './professionFacilityCatalog';
import { createEmptyProfessionFacilityLibraryStateV1, resolveCurrentProfessionFacilityCatalogV1 } from './professionFacilityCatalog';
import { createEmptyProfessionBookLibraryStateV1, resolveCurrentProfessionBookCatalogV1, type ProfessionBookLibraryStateV1 } from './professionBookCatalog';
import { createEmptyProfessionToolLibraryStateV1, resolveCurrentProfessionToolCatalogV1, type ProfessionToolLibraryStateV1 } from './professionToolCatalog';
import type { ProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';
import type { ProfessionJobProfileDefinitionV1 } from './professionJobProfileRules';
import { createEmptyProfessionJobProfileLibraryStateV1, resolveCurrentProfessionJobProfileCatalogV1 } from './professionJobProfileLibrary';

export type ProfessionJobProfileReferenceResolutionV1='RESOLVED'|'UNKNOWN'|'CONFLICT';
export interface ProfessionJobProfileReferenceV1 {
 sourceKind:'profession'|'job-profile'|'course'|'facility'|'qualification';sourceId:string;
 targetKind:'job-profile'|'qualification'|'course'|'book'|'tool'|'facility';targetId:string;
 resolution:ProfessionJobProfileReferenceResolutionV1;reason?:string;
}
export interface ProfessionJobProfileReferenceInputV1 {
 professionDefinitionLibrary?:ProfessionDefinitionLibraryStateV1;
 professionQualificationLibrary?:ProfessionQualificationLibraryStateV1;
 professionCourseLibrary?:ProfessionCourseLibraryStateV1;
 professionFacilityLibrary?:ProfessionFacilityLibraryStateV1;
 professionBookLibrary?:ProfessionBookLibraryStateV1;
 professionToolLibrary?:ProfessionToolLibraryStateV1;
 professionJobProfileLibrary?:ProfessionJobProfileLibraryStateV1;
}
type ResourceRow={id:string;lifecycle:string;professionDefinitionId?:string;professionDefinitionVersion?:number;};
function mapRows<T extends ResourceRow>(rows:readonly T[]):Map<string,T>{return new Map(rows.map(x=>[x.id,x]));}
function add(links:ProfessionJobProfileReferenceV1[],sourceKind:ProfessionJobProfileReferenceV1['sourceKind'],sourceId:string,
 targetKind:ProfessionJobProfileReferenceV1['targetKind'],targetId:string,target:ResourceRow|undefined,professionId:string,professionVersion:number):void{
 if(!target){links.push({sourceKind,sourceId,targetKind,targetId,resolution:'UNKNOWN',reason:'TARGET_DEFINITION_NOT_MATERIALIZED'});return;}
 if(target.lifecycle==='retired'){links.push({sourceKind,sourceId,targetKind,targetId,resolution:'CONFLICT',reason:'TARGET_DEFINITION_RETIRED'});return;}
 if(target.professionDefinitionId!==undefined&&target.professionDefinitionId!==professionId){
  links.push({sourceKind,sourceId,targetKind,targetId,resolution:'CONFLICT',reason:'TARGET_OWNED_BY_DIFFERENT_PROFESSION'});return;
 }
 if(target.professionDefinitionVersion!==undefined&&target.professionDefinitionVersion!==professionVersion){
  links.push({sourceKind,sourceId,targetKind,targetId,resolution:'UNKNOWN',reason:'TARGET_PINNED_TO_DIFFERENT_PROFESSION_VERSION'});return;
 }
 links.push({sourceKind,sourceId,targetKind,targetId,resolution:'RESOLVED'});
}
export function inspectProfessionJobProfileReferencesV1(input:ProfessionJobProfileReferenceInputV1):ProfessionJobProfileReferenceV1[]{
 const professionState=input.professionDefinitionLibrary||createEmptyProfessionDefinitionLibraryStateV1();
 const qualificationState=input.professionQualificationLibrary||createEmptyProfessionQualificationLibraryStateV1();
 const courseState=input.professionCourseLibrary||createEmptyProfessionCourseLibraryStateV1();
 const facilityState=input.professionFacilityLibrary||createEmptyProfessionFacilityLibraryStateV1();
 const profileState=input.professionJobProfileLibrary||createEmptyProfessionJobProfileLibraryStateV1();
 let professions:ReturnType<typeof resolveCurrentProfessionDefinitionCatalogV1>;
 let qualifications:ReturnType<typeof resolveCurrentProfessionQualificationCatalogV1>;
 let courses:ReturnType<typeof resolveCurrentProfessionCourseCatalogV1>;
 let facilities:ReturnType<typeof resolveCurrentProfessionFacilityCatalogV1>;
 let books:ReturnType<typeof resolveCurrentProfessionBookCatalogV1>;
 let tools:ReturnType<typeof resolveCurrentProfessionToolCatalogV1>;
 let profiles:ProfessionJobProfileDefinitionV1[];
 try{professions=resolveCurrentProfessionDefinitionCatalogV1(professionState,{includeRetired:true});}
 catch{return[{sourceKind:'profession',sourceId:'*',targetKind:'job-profile',targetId:'*',resolution:'CONFLICT',reason:'PROFESSION_LIBRARY_INVALID'}];}
 try{qualifications=resolveCurrentProfessionQualificationCatalogV1(qualificationState,professions,{includeRetired:true});}
 catch{return[{sourceKind:'job-profile',sourceId:'*',targetKind:'qualification',targetId:'*',resolution:'CONFLICT',reason:'QUALIFICATION_LIBRARY_INVALID'}];}
 try{courses=resolveCurrentProfessionCourseCatalogV1(courseState,professionState,{includeRetired:true});}
 catch{return[{sourceKind:'job-profile',sourceId:'*',targetKind:'course',targetId:'*',resolution:'CONFLICT',reason:'COURSE_LIBRARY_INVALID'}];}
 try{facilities=resolveCurrentProfessionFacilityCatalogV1(facilityState,professionState,{includeRetired:true});}
 catch{return[{sourceKind:'job-profile',sourceId:'*',targetKind:'facility',targetId:'*',resolution:'CONFLICT',reason:'FACILITY_LIBRARY_INVALID'}];}
 try{books=resolveCurrentProfessionBookCatalogV1(input.professionBookLibrary||createEmptyProfessionBookLibraryStateV1(),professionState,{includeRetired:true});}
 catch{return[{sourceKind:'job-profile',sourceId:'*',targetKind:'book',targetId:'*',resolution:'CONFLICT',reason:'BOOK_LIBRARY_INVALID'}];}
 try{tools=resolveCurrentProfessionToolCatalogV1(input.professionToolLibrary||createEmptyProfessionToolLibraryStateV1(),professionState,{includeRetired:true});}
 catch{return[{sourceKind:'job-profile',sourceId:'*',targetKind:'tool',targetId:'*',resolution:'CONFLICT',reason:'TOOL_LIBRARY_INVALID'}];}
 try{profiles=resolveCurrentProfessionJobProfileCatalogV1(profileState,professionState,{includeRetired:true});}
 catch{return[{sourceKind:'profession',sourceId:'*',targetKind:'job-profile',targetId:'*',resolution:'CONFLICT',reason:'JOB_PROFILE_LIBRARY_INVALID'}];}
 const profileById=mapRows(profiles),qualificationById=mapRows(qualifications),courseById=mapRows(courses),facilityById=mapRows(facilities);
 const bookById=mapRows(books),toolById=mapRows(tools);
 const links:ProfessionJobProfileReferenceV1[]=[];
 for(const profession of professions){if(profession.lifecycle==='retired')continue;
  for(const id of profession.jobProfileIds)add(links,'profession',profession.id,'job-profile',id,profileById.get(id),profession.id,profession.definitionVersion);
 }
 for(const profile of profiles){if(profile.lifecycle==='retired')continue;
  for(const id of profile.requiredQualificationIds)add(links,'job-profile',profile.id,'qualification',id,qualificationById.get(id),profile.professionDefinitionId,profile.professionDefinitionVersion);
  for(const id of profile.requiredCourseIds)add(links,'job-profile',profile.id,'course',id,courseById.get(id),profile.professionDefinitionId,profile.professionDefinitionVersion);
  for(const id of profile.requiredFacilityIds)add(links,'job-profile',profile.id,'facility',id,facilityById.get(id),profile.professionDefinitionId,profile.professionDefinitionVersion);
  for(const id of profile.requiredBookIds)add(links,'job-profile',profile.id,'book',id,bookById.get(id),profile.professionDefinitionId,profile.professionDefinitionVersion);
  for(const id of profile.requiredToolIds)add(links,'job-profile',profile.id,'tool',id,toolById.get(id),profile.professionDefinitionId,profile.professionDefinitionVersion);
 }
 // Courses, facility blueprints and qualifications use the same resource authority.
 // Qualification definitions do not pin a profession version; resolve their
 // book references against the current profession snapshot, not a guessed version.
 for(const course of courses){if(course.lifecycle==='retired')continue;
  for(const id of course.requiredBookIds)add(links,'course',course.id,'book',id,bookById.get(id),course.professionDefinitionId,course.professionDefinitionVersion);
  for(const id of course.requiredToolIds)add(links,'course',course.id,'tool',id,toolById.get(id),course.professionDefinitionId,course.professionDefinitionVersion);
 }
 for(const facility of facilities){if(facility.lifecycle==='retired')continue;
  for(const id of facility.requiredBookIds)add(links,'facility',facility.id,'book',id,bookById.get(id),facility.professionDefinitionId,facility.professionDefinitionVersion);
  for(const id of facility.requiredToolIds)add(links,'facility',facility.id,'tool',id,toolById.get(id),facility.professionDefinitionId,facility.professionDefinitionVersion);
 }
 for(const qualification of qualifications){if(qualification.lifecycle==='retired')continue;
  const owner=professions.find(p=>p.id===qualification.professionDefinitionId);
  for(const id of qualification.requiredBookIds)add(links,'qualification',qualification.id,'book',id,bookById.get(id),qualification.professionDefinitionId,owner?.definitionVersion ?? -1);
 }
 return links;
}
export function validateProfessionJobProfileReferencesV1(input:ProfessionJobProfileReferenceInputV1):string[]{
 return inspectProfessionJobProfileReferencesV1(input).filter(x=>x.resolution==='CONFLICT')
  .map(x=>'PROFESSION_JOB_PROFILE_REFERENCE:'+x.reason+':'+x.sourceId+':'+x.targetId);
}
