import React,{useEffect,useMemo,useState} from 'react';
import type {ProfessionJobProfileDefinitionV1} from '../domain/professionJobProfileRules';
import {
 createEmptyProfessionJobProfileLibraryStateV1,
 filterProfessionJobProfileCatalogV1,
 resolveCurrentProfessionJobProfileCatalogV1,
 validateProfessionJobProfileLibraryStateV1,
} from '../domain/professionJobProfileLibrary';
import {resolveCurrentProfessionDefinitionCatalogV1} from '../domain/professionDefinitionLibrary';
import {useWorldStore} from '../stores/useWorldStore';
import {useGameStore} from '../stores/useGameStore';

interface Props{onClose:()=>void;}
const EMPTY_LIBRARY=createEmptyProfessionJobProfileLibraryStateV1();

const ProfessionJobProfileLibraryPanel:React.FC<Props>=({onClose})=>{
 const professionLibrary=useWorldStore(state=>state.professionDefinitionLibrary);
 const library=useWorldStore(state=>state.professionJobProfileLibrary||EMPTY_LIBRARY);
 const createProfile=useWorldStore(state=>state.createProfessionJobProfileDefinition);
 const updateProfile=useWorldStore(state=>state.updateProfessionJobProfileDefinition);
 const duplicateProfile=useWorldStore(state=>state.duplicateProfessionJobProfileDefinition);
 const retireProfile=useWorldStore(state=>state.retireProfessionJobProfileDefinition);
 const worldHours=useGameStore(state=>state.gameTimeInHours||0);
 const [professionFilter,setProfessionFilter]=useState('');
 const [trackFilter,setTrackFilter]=useState<'all'|'life'|'cultivation'>('all');
 const [search,setSearch]=useState('');
 const [showRetired,setShowRetired]=useState(false);
 const [selectedId,setSelectedId]=useState('');
 const [newProfessionId,setNewProfessionId]=useState('');
 const [newId,setNewId]=useState('');
 const [newName,setNewName]=useState('');
 const [newJson,setNewJson]=useState('');
 const [editorJson,setEditorJson]=useState('');
 const [duplicateId,setDuplicateId]=useState('');
 const [duplicateName,setDuplicateName]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');

 const professions=useMemo(()=>{
  try{return resolveCurrentProfessionDefinitionCatalogV1(professionLibrary,{includeRetired:true});}
  catch{return [];}
 },[professionLibrary]);
 const availableProfessions=professions.filter(row=>row.lifecycle!=='retired');
 const validationErrors=useMemo(()=>{
  try{return validateProfessionJobProfileLibraryStateV1(library,professionLibrary);}
  catch{return ['职业岗位定义库状态无法读取'];}
 },[library,professionLibrary]);
 const definitions=useMemo(()=>{
  try{return resolveCurrentProfessionJobProfileCatalogV1(library,professionLibrary,{includeRetired:true});}
  catch{return [];}
 },[library,professionLibrary]);
 const visible=useMemo(()=>{
  try{
   const rows=filterProfessionJobProfileCatalogV1(library,professionLibrary,{
    ...(professionFilter?{professionDefinitionId:professionFilter}:{}),
    ...(trackFilter!=='all'?{careerTrack:trackFilter}:{}),includeRetired:showRetired,
   });
   const q=search.trim().toLocaleLowerCase();
   return rows.filter(row=>!q||[row.id,row.displayName,row.description,row.professionDefinitionId,...row.tags]
    .join(' ').toLocaleLowerCase().includes(q));
  }catch{return [];}
 },[library,professionLibrary,professionFilter,trackFilter,showRetired,search]);
 const selected=definitions.find(row=>row.id===selectedId)||visible[0]||null;
 const newProfession=availableProfessions.find(row=>row.id===newProfessionId)||availableProfessions[0]||null;
 const selectedProfession=selected?professions.find(row=>row.id===selected.professionDefinitionId)||null:null;
 const newIdLinked=!!newProfession&&!!newId.trim()&&newProfession.jobProfileIds.includes(newId.trim());
 const duplicateSnapshotCurrent=!!selectedProfession&&selectedProfession.definitionVersion===selected?.professionDefinitionVersion;
 const duplicateIdLinked=duplicateSnapshotCurrent&&!!selectedProfession?.jobProfileIds.includes(duplicateId.trim());
 const historyCount=Array.isArray(library.records)?library.records.length:0;

 useEffect(()=>{
  if(!selected){setEditorJson('');return;}
  setSelectedId(selected.id);setEditorJson(JSON.stringify(selected,null,2));
 },[selected?.id,selected?.definitionVersion]);

 useEffect(()=>{
  if(!newProfession||!newId.trim()){setNewJson('');return;}
  const definition:ProfessionJobProfileDefinitionV1={
   schemaVersion:1,definitionVersion:1,id:newId.trim(),displayName:newName.trim()||'新建职业岗位标准',
   description:'定义该职业岗位的最低职业阶级、技能要求、资格与教育资源门槛。',
   lifecycle:'draft',professionDefinitionId:newProfession.id,
   professionDefinitionVersion:newProfession.definitionVersion,careerTrack:newProfession.careerTrack,
   minimumCareerGrade:1,
   skillRequirements:newProfession.skillTree.nodes[0]?[{
    skillNodeId:newProfession.skillTree.nodes[0].nodeId,
    minimumSkillTier:newProfession.skillTree.nodes[0].minimumSkillTier,required:true,
   }]:[],
   requiredQualificationIds:[],requiredCourseIds:[],requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
   responsibilities:['履行岗位职责','遵守职业规范'],tags:['职业岗位'],
   lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
    'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
   provenance:{sourceKind:'player-authored',sourceId:newId.trim(),catalogVersion:1},
  };
  setNewJson(JSON.stringify(definition,null,2));
 },[newProfession?.id,newProfession?.definitionVersion,newId,newName]);

 const run=async(action:()=>Promise<unknown>,success:string)=>{
  if(busy||validationErrors.length>0)return;
  setBusy(true);setError('');setMessage('');
  try{await action();setMessage(success);}
  catch(reason){setError(reason instanceof Error?reason.message:String(reason));}
  finally{setBusy(false);}
 };
 const createOne=()=>run(async()=>{
  if(!newProfession||!newId.trim()||!newName.trim())throw new Error('请填写岗位标准 ID、名称并选择所属职业。');
  if(!newProfession.jobProfileIds.includes(newId.trim())){
   throw new Error('请先在该职业定义的“岗位定义 ID”列表中登记此 ID，并保存职业新版本。');
  }
  const parsed=JSON.parse(newJson) as ProfessionJobProfileDefinitionV1;
  return createProfile({definition:{
   ...parsed,id:newId.trim(),definitionVersion:1,displayName:newName.trim(),lifecycle:'draft',
   professionDefinitionId:newProfession.id,professionDefinitionVersion:newProfession.definitionVersion,
   careerTrack:newProfession.careerTrack,
   provenance:{sourceKind:'player-authored',sourceId:newId.trim(),catalogVersion:1},
  },source:'manual',createdAtWorldHours:worldHours}).then(result=>{
   setSelectedId(newId.trim());setNewId('');setNewName('');return result;
  });
 },'职业岗位标准已创建为 draft；尚未发布招聘空缺或雇佣任何人物。');

 const saveEdit=()=>run(async()=>{
  if(!selected)throw new Error('请先选择岗位标准。');
  const parsed=JSON.parse(editorJson) as ProfessionJobProfileDefinitionV1;
  return updateProfile({profileId:selected.id,expectedVersion:selected.definitionVersion,
   candidate:{...parsed,id:selected.id,definitionVersion:selected.definitionVersion+1},
   source:'manual',updatedAtWorldHours:worldHours});
 },'岗位标准已保存为新的不可变版本。');

 const duplicateSelected=()=>run(async()=>{
  if(!selected||!duplicateId.trim()||!duplicateName.trim())throw new Error('请填写副本岗位 ID 与名称。');
  if(!duplicateSnapshotCurrent)throw new Error('源岗位标准绑定历史职业快照；跨版本复制会改变准入语义，当前禁止。');
  if(!selectedProfession?.jobProfileIds.includes(duplicateId.trim())){
   throw new Error('请先在该职业定义的“岗位定义 ID”列表登记副本 ID，并保存职业新版本。');
  }
  const result=await duplicateProfile({sourceProfileId:selected.id,newProfileId:duplicateId.trim(),
   newDisplayName:duplicateName.trim(),createdAtWorldHours:worldHours});
  setSelectedId(duplicateId.trim());setDuplicateId('');setDuplicateName('');return result;
 },'岗位标准副本已创建为独立 draft 版本。');

 const retireSelected=()=>run(async()=>{
  if(!selected)throw new Error('请先选择岗位标准。');
  return retireProfile({profileId:selected.id,expectedVersion:selected.definitionVersion,retiredAtWorldHours:worldHours});
 },'岗位标准已退役，历史版本保留。');
 const invalid=validationErrors.length>0;

 return <div className="fixed inset-0 z-[126] flex items-center justify-center bg-black/85 p-3"
  onClick={event=>{event.stopPropagation();onClose();}}>
  <div className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-violet-800 bg-gray-900 shadow-2xl"
   onClick={event=>event.stopPropagation()}>
   <div className="flex items-center justify-between gap-3 border-b border-gray-700 px-5 py-3">
    <div><h2 className="text-lg font-bold text-violet-200">Profession Job Profile · 职业岗位标准库</h2>
     <p className="text-[10px] text-gray-500">岗位定义 ≠ 雇主招聘空缺 ≠ 人物雇佣合同</p></div>
    <div className="flex items-center gap-3 text-xs text-gray-400">
     <span>岗位标准 {visible.length} · 历史版本 {historyCount}</span>
     <button type="button" onClick={onClose} className="text-2xl leading-none hover:text-white">&times;</button>
    </div>
   </div>
   <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 xl:grid-cols-[minmax(300px,0.85fr)_minmax(560px,1.5fr)] xl:overflow-hidden">
    <section className="flex min-h-[420px] flex-col gap-3 rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
     <select value={professionFilter} onChange={event=>setProfessionFilter(event.target.value)}
      className="rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
      <option value="">全部职业定义</option>
      {professions.map(row=><option key={row.id} value={row.id}>{row.displayName} · {row.id}</option>)}
     </select>
     <div className="grid grid-cols-2 gap-2">
      <select value={trackFilter} onChange={event=>setTrackFilter(event.target.value as typeof trackFilter)}
       className="rounded border border-gray-700 bg-gray-900 px-2 py-2 text-[10px] text-white">
       <option value="all">全部职业轨道</option><option value="life">生活职业 5 阶</option><option value="cultivation">修行职业 12 阶</option>
      </select>
      <label className="flex items-center gap-1 text-[10px] text-gray-400">
       <input type="checkbox" checked={showRetired} onChange={event=>setShowRetired(event.target.checked)}/>显示退役
      </label>
     </div>
     <input value={search} onChange={event=>setSearch(event.target.value)} placeholder="搜索岗位名称、ID、职业或标签"
      className="rounded border border-gray-700 bg-gray-900 px-3 py-2 text-xs text-white"/>
     <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
      {visible.map(row=><button key={row.id} type="button" onClick={()=>setSelectedId(row.id)}
       className={selected?.id===row.id?'w-full rounded border border-violet-500 bg-violet-950/50 p-3 text-left':'w-full rounded border border-gray-800 bg-gray-900/80 p-3 text-left hover:border-gray-600'}>
       <div className="flex items-start justify-between gap-2"><b className="text-xs text-gray-100">{row.displayName}</b>
        <span className="rounded bg-gray-800 px-2 py-0.5 text-[9px] text-gray-300">职业阶 {row.minimumCareerGrade}+</span></div>
       <p className="mt-1 text-[10px] text-gray-400">{row.careerTrack==='life'?'生活职业':'修行职业'} · {row.lifecycle}</p>
       <p className="mt-1 break-all text-[9px] text-gray-600">{row.id} · Profile v{row.definitionVersion} · Profession v{row.professionDefinitionVersion}</p>
       <p className="mt-1 text-[9px] text-gray-500">技能门槛 {row.skillRequirements.length} · 资格 {row.requiredQualificationIds.length} · 课程 {row.requiredCourseIds.length}</p>
      </button>)}
      {!visible.length&&<p className="py-8 text-center text-xs text-gray-500">暂无匹配的岗位标准。</p>}
     </div>
    </section>
    <section className="min-h-[520px] space-y-3 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
     {invalid&&<div className="rounded border border-red-800 bg-red-950/50 p-3 text-[10px] text-red-200">岗位标准库校验失败：{validationErrors.join('；')}。所有写入已停用。</div>}
     <div className="rounded-lg border border-violet-900/70 bg-violet-950/20 p-3">
      <h3 className="text-sm font-semibold text-violet-200">新建职业岗位标准</h3>
      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
       <label className="text-[10px] text-gray-400">所属职业
        <select value={newProfession?.id||''} onChange={event=>setNewProfessionId(event.target.value)}
         className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
         {availableProfessions.map(row=><option key={row.id} value={row.id}>{row.displayName} · {row.careerTrack==='life'?'5 阶':'12 阶'}</option>)}
        </select>
       </label>
       <label className="text-[10px] text-gray-400">岗位标准 ID<input value={newId} onChange={event=>setNewId(event.target.value)}
        className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white"/></label>
       <label className="text-[10px] text-gray-400">显示名称<input value={newName} onChange={event=>setNewName(event.target.value)}
        className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white"/></label>
      </div>
      {!!newId.trim()&&newProfession&&!newIdLinked&&<p className="mt-2 rounded border border-amber-800 bg-amber-950/30 p-2 text-[10px] text-amber-200">
       尚未在该职业定义的 jobProfileIds 中登记此 ID。请先在职业定义编辑器登记该 ID 并保存职业新版本。</p>}
      <details className="mt-3"><summary className="cursor-pointer text-[10px] text-violet-200">岗位准入结构 JSON（职业阶级、技能节点/等级、资格、课程、教材、工具、设施）</summary>
       <textarea rows={17} value={newJson} onChange={event=>setNewJson(event.target.value)} spellCheck={false}
        className="mt-2 w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 font-mono text-[10px] text-white"/></details>
      <button type="button" disabled={busy||invalid||!newProfession||!newId.trim()||!newName.trim()||!newIdLinked}
       onClick={()=>void createOne()} className="mt-3 rounded bg-violet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
       创建岗位标准（draft，不发布招聘）
      </button>
     </div>
     {selected&&<div className="space-y-3 rounded-lg border border-gray-800 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
       <div><h3 className="text-sm font-semibold text-white">{selected.displayName}</h3>
        <p className="text-[9px] text-gray-500">{selected.id} · v{selected.definitionVersion} · {selected.lifecycle}</p></div>
       <button type="button" disabled={busy||invalid||selected.lifecycle==='retired'} onClick={()=>void retireSelected()}
        className="rounded border border-amber-800 px-3 py-1.5 text-[10px] text-amber-200 disabled:opacity-40">退役（保留历史）</button>
      </div>
      <textarea rows={19} value={editorJson} onChange={event=>setEditorJson(event.target.value)} spellCheck={false}
       className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 font-mono text-[10px] text-white"/>
      <button type="button" disabled={busy||invalid||selected.lifecycle==='retired'||!editorJson.trim()} onClick={()=>void saveEdit()}
       className="rounded bg-emerald-700 px-3 py-2 text-xs text-white disabled:opacity-40">保存新版本</button>
      <div className="grid grid-cols-1 gap-2 border-t border-gray-800 pt-3 md:grid-cols-3">
       <label className="text-[9px] text-gray-500">副本岗位 ID<input value={duplicateId} onChange={event=>setDuplicateId(event.target.value)}
        className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-[10px] text-white"/></label>
       <label className="text-[9px] text-gray-500">副本名称<input value={duplicateName} onChange={event=>setDuplicateName(event.target.value)}
        className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-[10px] text-white"/></label>
       <button type="button" disabled={busy||invalid||!duplicateId.trim()||!duplicateName.trim()||!duplicateIdLinked}
        onClick={()=>void duplicateSelected()} className="self-end rounded border border-violet-700 px-3 py-2 text-[10px] text-violet-200 disabled:opacity-40">复制为新岗位标准</button>
      </div>
      {!duplicateSnapshotCurrent&&<p className="text-[9px] text-amber-300">该岗位标准绑定历史职业快照，当前禁止跨版本复制。</p>}
      <p className="text-[9px] text-amber-300">岗位标准只定义候选人最低能力要求；不会创建招聘空缺、雇佣角色、工资合同或组织职位。招聘与雇佣仍由现有势力岗位和专业雇佣流程管理。</p>
     </div>}
    </section>
   </div>
   {(error||message)&&<div className="border-t border-gray-700 px-5 py-2 text-xs">{error&&<p className="text-red-300">{error}</p>}{message&&<p className="text-emerald-300">{message}</p>}</div>}
   <div className="border-t border-gray-700 px-5 py-2 text-[10px] text-gray-500">Profession Job Profile Library · Append-only · WorldStore authority · no vacancy or contract mutation</div>
  </div>
 </div>;
};
export default ProfessionJobProfileLibraryPanel;
