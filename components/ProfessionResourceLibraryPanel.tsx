import React, { useState } from 'react';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { ItemCategory, ItemType } from '../types';
import { bindProfessionBookItem, unbindProfessionBookItem } from '../services/professionBookItemBindingService';
import { bindProfessionToolItem, unbindProfessionToolItem } from '../services/professionToolItemBindingService';
import {
  createEmptyProfessionBookItemBindingStateV1, resolveCurrentProfessionBookItemBindingsV1,
  validateProfessionBookItemBindingStateV1,
} from '../domain/professionBookItemBindingRules';
import {
  createEmptyProfessionToolItemBindingStateV1, resolveCurrentProfessionToolItemBindingsV1,
  validateProfessionToolItemBindingStateV1, isProfessionToolKindPortableV1,
} from '../domain/professionToolItemBindingRules';
import { resolveCurrentProfessionDefinitionCatalogV1, createEmptyProfessionDefinitionLibraryStateV1, type ProfessionDefinitionLibraryStateV1 } from '../domain/professionDefinitionLibrary';
import type { ProfessionDefinitionV1 } from '../domain/professionDefinitionCatalog';
import type { ProfessionResourceDefinitionBaseV1, ProfessionResourceLibraryStateV1 } from '../domain/professionResourceCatalogCore';
import { resolveCurrentProfessionBookCatalogV1, type ProfessionBookDefinitionV1 } from '../domain/professionBookCatalog';
import { resolveCurrentProfessionToolCatalogV1, type ProfessionToolDefinitionV1 } from '../domain/professionToolCatalog';

type Kind = 'book' | 'tool';
type Config<D extends ProfessionResourceDefinitionBaseV1> = {
  kind: Kind;
  library: ProfessionResourceLibraryStateV1<D>;
  professions: ProfessionDefinitionLibraryStateV1;
  resolve: (s: ProfessionResourceLibraryStateV1<D>, p: ProfessionDefinitionLibraryStateV1, o: {includeRetired: boolean}) => D[];
  template: (p: ProfessionDefinitionV1, id: string) => D;
  create: (definitions: D[], hours: number) => Promise<unknown>;
  update: (candidate: D, expected: number, hours: number) => Promise<unknown>;
  duplicate: (sourceId: string, candidate: D, hours: number) => Promise<unknown>;
  activate: (id: string, expected: number, hours: number) => Promise<unknown>;
  retire: (id: string, expected: number, hours: number) => Promise<unknown>;
  onClose: () => void;
};
function base(p: ProfessionDefinitionV1, id: string): ProfessionResourceDefinitionBaseV1 {
  return {schemaVersion:1,definitionVersion:1,id,displayName:'新专业资源',description:'职业资源定义。',
    lifecycle:'draft',professionDefinitionId:p.id,professionDefinitionVersion:p.definitionVersion,
    careerTrack:p.careerTrack,minimumCareerGrade:1,supportedSkillNodeIds:[],requiredQualificationIds:[],
    requiredCourseIds:[],tags:[],lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack'],
    provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1}};
}
function ResourcePanel<D extends ProfessionResourceDefinitionBaseV1>(props: Config<D>) {
  const {kind,library,professions}=props;
  const hours=useGameStore(s=>s.gameTimeInHours || 0);
  const protagonist=useCharacterStore(s=>s.getProtagonist());
  const protagonistId=protagonist?.characterId || '';
  const playerInventory=useInventoryStore(s=>s.inventory);
  const worldBookLibrary=useWorldStore(s=>s.professionBookLibrary);
  const worldBindingState=useWorldStore(s=>s.professionBookItemBindingState);
  const bindingState=worldBindingState===undefined?createEmptyProfessionBookItemBindingStateV1():worldBindingState;
  const worldToolLibrary=useWorldStore(s=>s.professionToolLibrary);
  const worldToolBindingState=useWorldStore(s=>s.professionToolItemBindingState);
  const toolBindingState=worldToolBindingState===undefined?createEmptyProfessionToolItemBindingStateV1():worldToolBindingState;
  const [bindingItemId,setBindingItemId]=useState('');
  const [bindingBusy,setBindingBusy]=useState(false);
  const [bindingMessage,setBindingMessage]=useState('');
  const [professionId,setProfessionId]=useState('');
  const [selectedId,setSelectedId]=useState('');
  const [newId,setNewId]=useState('');
  const [json,setJson]=useState('');
  const [bulk,setBulk]=useState('[]');
  const [copyId,setCopyId]=useState('');
  const [showRetired,setShowRetired]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  let all:D[]=[], available:ProfessionDefinitionV1[]=[], invalid='';
  try {
    all=props.resolve(library,professions,{includeRetired:true});
    available=resolveCurrentProfessionDefinitionCatalogV1(professions,{includeRetired:true});
  } catch (e) { invalid=e instanceof Error?e.message:String(e); }
  const visible=all.filter(x=>(showRetired||x.lifecycle!=='retired')&&(!professionId||x.professionDefinitionId===professionId));
  const selected=all.find(x=>x.id===selectedId);
  const selectedBook=kind==='book'&&selected?selected as unknown as ProfessionBookDefinitionV1:null;
  const selectedTool=kind==='tool'&&selected?selected as unknown as ProfessionToolDefinitionV1:null;
  let bindingErrors:string[]=[];
  let currentBookBindings:ReturnType<typeof resolveCurrentProfessionBookItemBindingsV1>=[];
  let allCurrentBindings:ReturnType<typeof resolveCurrentProfessionBookItemBindingsV1>=[];
  let currentToolBindings:ReturnType<typeof resolveCurrentProfessionToolItemBindingsV1>=[];
  let allCurrentToolBindings:ReturnType<typeof resolveCurrentProfessionToolItemBindingsV1>=[];
  if(kind==='book'){
    bindingErrors=validateProfessionBookItemBindingStateV1(bindingState,worldBookLibrary,professions);
    if(bindingErrors.length===0){
      allCurrentBindings=resolveCurrentProfessionBookItemBindingsV1(bindingState);
      if(selectedBook)currentBookBindings=allCurrentBindings.filter(row=>playerInventory.some(item=>item.id===row.itemId));
    }
  }else{
    bindingErrors=validateProfessionToolItemBindingStateV1(toolBindingState,worldToolLibrary,professions);
    if(bindingErrors.length===0){
      allCurrentToolBindings=resolveCurrentProfessionToolItemBindingsV1(toolBindingState);
      if(selectedTool)currentToolBindings=allCurrentToolBindings.filter(row=>playerInventory.some(item=>item.id===row.itemId));
    }
  }
  const boundItemIds=new Set((kind==='book'?allCurrentBindings:allCurrentToolBindings).map(row=>row.itemId));
  const bindableItems=playerInventory.filter(item=>(kind==='book'
    ? item.category===ItemCategory.BOOK&&item.type===ItemType.PROFESSION_BOOK
    : item.category===ItemCategory.SPECIAL&&item.type===ItemType.SPECIAL_EQUIPMENT)&&!boundItemIds.has(item.id));
  const owner=available.find(x=>x.id===professionId&&x.lifecycle!=='retired');
  const registered=(p:ProfessionDefinitionV1,id:string)=> (kind==='book'?p.bookIds:p.toolIds).includes(id);
  const run=async (fn:()=>Promise<unknown>,success:string)=>{
    if(busy||invalid)return;
    setBusy(true);setMessage('');
    try {await fn();setMessage(success);} catch(e){setMessage(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };
  const prepare=()=>{
    if(!owner||!registered(owner,newId.trim())){setMessage('请先在职业定义中登记该资源 ID。');return;}
    setJson(JSON.stringify(props.template(owner,newId.trim()),null,2));setSelectedId('');setMessage('已生成草稿，可编辑 JSON 后创建。');
  };
  const create=()=>run(async()=>{
    const d=JSON.parse(json) as D;
    if(!owner||d.professionDefinitionId!==owner.id||d.id!==newId.trim())throw Error('草稿与所选职业或 ID 不一致。');
    await props.create([d],hours);setSelectedId(d.id);setNewId('');
  },'已创建资源定义。');
  const createBulk=()=>run(async()=>{
    const rows=JSON.parse(bulk) as D[];
    if(!Array.isArray(rows)||rows.length<1||rows.length>100)throw Error('请输入 1–100 项完整定义数组。');
    await props.create(rows,hours);setSelectedId(rows[0].id);setBulk('[]');
  },'批量创建完成。');
  const select=(d:D)=>{setSelectedId(d.id);setJson(JSON.stringify(d,null,2));setMessage('');setBindingMessage('');setBindingItemId('');};
  const bindSelectedPhysicalBook=async()=>{
    if(!selectedBook||selectedBook.lifecycle!=='active'||!protagonistId||!bindingItemId||bindingBusy||bindingErrors.length)return;
    setBindingBusy(true);setBindingMessage('');
    try{
      await bindProfessionBookItem({actorCharacterId:protagonistId,itemId:bindingItemId,
        bookDefinitionId:selectedBook.id,bookDefinitionVersion:selectedBook.definitionVersion,
        expectedBindingRevision:bindingState.revision});
      setBindingMessage('已将现有实体书绑定到当前职业书籍定义；未创建、复制或消耗物品。');
      setBindingItemId('');
    }catch(error){setBindingMessage(error instanceof Error?error.message:String(error));}
    finally{setBindingBusy(false);}
  };
  const unbindPhysicalBook=async(row:ReturnType<typeof resolveCurrentProfessionBookItemBindingsV1>[number])=>{
    if(!protagonistId||bindingBusy||bindingErrors.length)return;
    setBindingBusy(true);setBindingMessage('');
    try{
      await unbindProfessionBookItem({actorCharacterId:protagonistId,itemId:row.itemId,
        expectedBindingVersion:row.bindingVersion,expectedBindingRevision:bindingState.revision});
      setBindingMessage('已解除实体书绑定；物品本身未被移动或删除。');
    }catch(error){setBindingMessage(error instanceof Error?error.message:String(error));}
    finally{setBindingBusy(false);}
  };
  const bindSelectedPhysicalTool=async()=>{
    if(!selectedTool||selectedTool.lifecycle!=='active'||!isProfessionToolKindPortableV1(selectedTool.toolKind)
      ||!protagonistId||!bindingItemId||bindingBusy||bindingErrors.length)return;
    setBindingBusy(true);setBindingMessage('');
    try{
      await bindProfessionToolItem({actorCharacterId:protagonistId,itemId:bindingItemId,
        toolDefinitionId:selectedTool.id,toolDefinitionVersion:selectedTool.definitionVersion,
        expectedBindingRevision:toolBindingState.revision});
      setBindingMessage('已将现有实体工具绑定到当前职业工具定义；未创建、复制或消耗物品。');
      setBindingItemId('');
    }catch(error){setBindingMessage(error instanceof Error?error.message:String(error));}
    finally{setBindingBusy(false);}
  };
  const unbindPhysicalTool=async(row:ReturnType<typeof resolveCurrentProfessionToolItemBindingsV1>[number])=>{
    if(!protagonistId||bindingBusy||bindingErrors.length)return;
    setBindingBusy(true);setBindingMessage('');
    try{
      await unbindProfessionToolItem({actorCharacterId:protagonistId,itemId:row.itemId,
        expectedBindingVersion:row.bindingVersion,expectedBindingRevision:toolBindingState.revision});
      setBindingMessage('已解除实体工具绑定；物品本身未被移动或删除。');
    }catch(error){setBindingMessage(error instanceof Error?error.message:String(error));}
    finally{setBindingBusy(false);}
  };
  const update=()=>run(async()=>{
    if(!selected)throw Error('请选择定义。');
    const d=JSON.parse(json) as D;
    if(d.id!==selected.id)throw Error('更新不能更改 ID。');
    await props.update(d,selected.definitionVersion,hours);
  },'定义已更新。');
  const duplicate=()=>run(async()=>{
    if(!selected)throw Error('请选择定义。');
    const p=available.find(x=>x.id===selected.professionDefinitionId&&x.definitionVersion===selected.professionDefinitionVersion);
    if(!p||!registered(p,copyId.trim()))throw Error('请先在相同职业版本登记新 ID。');
    const d={...selected,id:copyId.trim(),definitionVersion:1,lifecycle:'draft',
      provenance:{sourceKind:'player-authored',sourceId:copyId.trim(),catalogVersion:1}} as D;
    await props.duplicate(selected.id,d,hours);setSelectedId(d.id);setJson(JSON.stringify(d,null,2));setCopyId('');
  },'已复制定义。');
  const button='rounded border border-gray-600 px-3 py-1 text-xs text-gray-100 disabled:opacity-40';
  const input='rounded border border-gray-700 bg-gray-950 p-2 text-xs text-white';
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
    <div className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-lg border border-gray-700 bg-gray-900 p-4 text-gray-100">
      <div className="flex justify-between"><h2 className="font-bold">{kind==='book'?'职业书籍':'职业工具'}定义库</h2><button className={button} onClick={props.onClose}>关闭</button></div>
      <p className="text-xs text-gray-400">版本化元数据；不创建物品、技能或学习任务。先在职业定义登记 ID。</p>
      <select className={input} value={professionId} onChange={e=>setProfessionId(e.target.value)}>
        <option value="">全部职业 / 请选择创建职业</option>
        {available.filter(p=>p.lifecycle!=='retired').map(p=><option key={p.id} value={p.id}>{p.displayName} · {p.id} v{p.definitionVersion}</option>)}
      </select>
      <label className="text-xs"><input type="checkbox" checked={showRetired} onChange={e=>setShowRetired(e.target.checked)}/> 显示退役定义</label>
      <div className="flex flex-wrap gap-2">{visible.map(d=><button key={d.id} className={button} onClick={()=>select(d)}>{d.displayName} · v{d.definitionVersion} · {d.lifecycle}</button>)}</div>
      <div className="flex gap-2"><input className={input} placeholder="新定义 ID" value={newId} onChange={e=>setNewId(e.target.value)}/><button className={button} onClick={prepare}>生成模板</button></div>
      {kind==='book'&&selectedBook&&<section className="rounded border border-gray-700 bg-gray-950/60 p-3">
        <h3 className="text-sm font-semibold">实体职业书籍绑定</h3>
        <p className="mt-1 text-xs text-gray-400">只绑定主角当前背包中已存在的职业技能书实例。绑定不会创建、复制、移动或消耗物品；书籍定义必须先激活。</p>
        {bindingErrors.length>0&&<p className="mt-2 text-xs text-amber-200">绑定账本无效，已停止操作：{bindingErrors.join('；')}</p>}
        {selectedBook.lifecycle!=='active'&&<p className="mt-2 text-xs text-amber-200">当前定义尚未激活，不能绑定实体书。</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <select className={input} value={bindingItemId} onChange={e=>setBindingItemId(e.target.value)}>
            <option value="">选择当前背包中的未绑定职业技能书</option>
            {bindableItems.map(item=><option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
          </select>
          <button disabled={bindingBusy||!!invalid||bindingErrors.length>0||!protagonistId
            ||selectedBook.lifecycle!=='active'||!bindingItemId} className={button} onClick={bindSelectedPhysicalBook}>
            {bindingBusy?'处理中…':'绑定现有实体书'}
          </button>
        </div>
        {currentBookBindings.length>0?<div className="mt-3 space-y-2">
          <p className="text-xs text-gray-300">当前背包中已绑定的实体职业书（包含历史定义版本）：</p>
          {currentBookBindings.map(row=><div key={row.recordId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{playerInventory.find(item=>item.id===row.itemId)?.name||row.itemId} · {row.itemId} · {row.bookDefinitionId} v{row.bookDefinitionVersion} · 绑定版本 {row.bindingVersion}</span>
            <button disabled={bindingBusy||bindingErrors.length>0} className={button} onClick={()=>unbindPhysicalBook(row)}>解除绑定</button>
          </div>)}
        </div>:<p className="mt-2 text-xs text-gray-500">当前背包中尚无已绑定实体职业书。</p>}
        {bindingMessage&&<p className="mt-2 text-xs text-amber-200">{bindingMessage}</p>}
      </section>}
      {kind==='tool'&&selectedTool&&<section className="rounded border border-gray-700 bg-gray-950/60 p-3">
        <h3 className="text-sm font-semibold">实体职业工具绑定</h3>
        <p className="mt-1 text-xs text-gray-400">只绑定主角当前背包中已存在的便携式职业工具实例。绑定不会创建、复制、移动或消耗物品；工具定义必须先激活。工作站和软件工具需独立设施/许可证据，不在此伪装成实体物品。</p>
        {bindingErrors.length>0&&<p className="mt-2 text-xs text-amber-200">绑定账本无效，已停止操作：{bindingErrors.join('；')}</p>}
        {selectedTool.lifecycle!=='active'&&<p className="mt-2 text-xs text-amber-200">当前定义尚未激活，不能绑定实体工具。</p>}
        {!isProfessionToolKindPortableV1(selectedTool.toolKind)&&<p className="mt-2 text-xs text-amber-200">此工具类型不是可携带实物；应由设施/许可访问证据满足，不可绑定背包物品。</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <select className={input} value={bindingItemId} onChange={e=>setBindingItemId(e.target.value)}>
            <option value="">选择当前背包中的未绑定实体工具</option>
            {bindableItems.map(item=><option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
          </select>
          <button disabled={bindingBusy||!!invalid||bindingErrors.length>0||!protagonistId
            ||selectedTool.lifecycle!=='active'||!isProfessionToolKindPortableV1(selectedTool.toolKind)||!bindingItemId}
            className={button} onClick={bindSelectedPhysicalTool}>
            {bindingBusy?'处理中…':'绑定现有实体工具'}
          </button>
        </div>
        {currentToolBindings.length>0?<div className="mt-3 space-y-2">
          <p className="text-xs text-gray-300">当前背包中已绑定的实体职业工具（包含历史定义版本）：</p>
          {currentToolBindings.map(row=><div key={row.recordId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{playerInventory.find(item=>item.id===row.itemId)?.name||row.itemId} · {row.itemId} · {row.toolDefinitionId} v{row.toolDefinitionVersion} · 绑定版本 {row.bindingVersion}</span>
            <button disabled={bindingBusy||bindingErrors.length>0} className={button} onClick={()=>unbindPhysicalTool(row)}>解除绑定</button>
          </div>)}
        </div>:<p className="mt-2 text-xs text-gray-500">当前背包中尚无已绑定实体职业工具。</p>}
        {bindingMessage&&<p className="mt-2 text-xs text-amber-200">{bindingMessage}</p>}
      </section>}
            <textarea className={input} rows={12} value={json} onChange={e=>setJson(e.target.value)} placeholder="定义 JSON"/>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy||!!invalid||!owner||!newId.trim()} className={button} onClick={create}>创建草稿</button>
        <button disabled={busy||!!invalid||!selected} className={button} onClick={update}>保存新版本</button>
        <button disabled={busy||!!invalid||!selected} className={button} onClick={()=>selected&&run(()=>props.activate(selected.id,selected.definitionVersion,hours),'已激活。')}>激活</button>
        <button disabled={busy||!!invalid||!selected} className={button} onClick={()=>selected&&run(()=>props.retire(selected.id,selected.definitionVersion,hours),'已退役。')}>退役</button>
      </div>
      <div className="flex gap-2"><input className={input} placeholder="已登记的副本 ID" value={copyId} onChange={e=>setCopyId(e.target.value)}/><button disabled={busy||!!invalid||!selected} className={button} onClick={duplicate}>复制选中定义</button></div>
      <label className="text-xs">批量完整定义 JSON 数组（1–100 项）</label>
      <textarea className={input} rows={3} value={bulk} onChange={e=>setBulk(e.target.value)}/>
      <button disabled={busy||!!invalid} className={button} onClick={createBulk}>原子批量创建</button>
      {(invalid||message)&&<p className="text-xs text-amber-200">{invalid||message}</p>}
    </div>
  </div>;
}
export default function ProfessionResourceLibraryPanel({kind,onClose}:{kind:Kind;onClose:()=>void}) {
  const w=useWorldStore();
  const professions=w.professionDefinitionLibrary||createEmptyProfessionDefinitionLibraryStateV1();
  if(kind==='book')return <ResourcePanel<ProfessionBookDefinitionV1> kind={kind} library={w.professionBookLibrary} professions={professions} onClose={onClose}
    resolve={resolveCurrentProfessionBookCatalogV1}
    template={(p,id)=>({...base(p,id),bookKind:'reference-work',contentSections:[{sectionId:'section.introduction',title:'导论',summary:'职业知识与规范。'}],learningObjectives:['理解职业知识'],readingWorldHours:8})}
    create={(definitions,h)=>w.createProfessionBookDefinitionsBulk({definitions,source:'manual',createdAtWorldHours:h})}
    update={(candidate,expected,h)=>w.updateProfessionBookDefinition({definitionId:candidate.id,expectedVersion:expected,candidate,source:'manual',updatedAtWorldHours:h})}
    duplicate={(sourceDefinitionId,candidate,h)=>w.duplicateProfessionBookDefinition({sourceDefinitionId,candidate,source:'manual',createdAtWorldHours:h})}
    activate={(definitionId,expectedVersion,h)=>w.activateProfessionBookDefinition({definitionId,expectedVersion,activatedAtWorldHours:h})}
    retire={(definitionId,expectedVersion,h)=>w.retireProfessionBookDefinition({definitionId,expectedVersion,retiredAtWorldHours:h})}/>;
  return <ResourcePanel<ProfessionToolDefinitionV1> kind={kind} library={w.professionToolLibrary} professions={professions} onClose={onClose}
    resolve={resolveCurrentProfessionToolCatalogV1}
    template={(p,id)=>({...base(p,id),toolKind:'instrument',operatingModes:['manual'],capabilities:['专业辅助'],useCases:['职业实务'],safetyConstraints:['遵循职业规范']})}
    create={(definitions,h)=>w.createProfessionToolDefinitionsBulk({definitions,source:'manual',createdAtWorldHours:h})}
    update={(candidate,expected,h)=>w.updateProfessionToolDefinition({definitionId:candidate.id,expectedVersion:expected,candidate,source:'manual',updatedAtWorldHours:h})}
    duplicate={(sourceDefinitionId,candidate,h)=>w.duplicateProfessionToolDefinition({sourceDefinitionId,candidate,source:'manual',createdAtWorldHours:h})}
    activate={(definitionId,expectedVersion,h)=>w.activateProfessionToolDefinition({definitionId,expectedVersion,activatedAtWorldHours:h})}
    retire={(definitionId,expectedVersion,h)=>w.retireProfessionToolDefinition({definitionId,expectedVersion,retiredAtWorldHours:h})}/>;
}
