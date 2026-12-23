import '../domain/mediaModelExtensions';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Character } from '../types';
import type { PortraitAsset, PortraitAssetGender } from '../domain/portraitAssetTypes';
import { addPortraitAsset, deletePortraitAsset, getAllPortraitAssets, getPortraitAsset, updatePortraitAsset, withPortraitAssetMutationLock } from '../services/portraitAssetService';
import { updateCharacterAuthoritatively } from '../services/authoritativeCharacterService';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useGameStore } from '../stores/useGameStore';
import { canonicalizeGender } from '../services/genderUtils';

const AssetPreview: React.FC<{ file: File; alt: string; aspect: string }> = ({ file, alt, aspect }) => {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        const next = URL.createObjectURL(file);
        setUrl(next);
        return () => URL.revokeObjectURL(next);
    }, [file]);
    return <div className={`${aspect} overflow-hidden rounded-lg bg-gray-950`}>{url && <img src={url} alt={alt} className="h-full w-full object-cover" />}</div>;
};

interface AssetCardProps {
    asset: PortraitAsset;
    assigned: boolean;
    canAssign: boolean;
    onSelect: () => void;
    onRename: () => void;
    onDelete: () => void;
    onReplace: (field: 'portraitFile' | 'fullBodyFile', file: File) => Promise<void>;
}

const AssetCard: React.FC<AssetCardProps> = ({ asset, assigned, canAssign, onSelect, onRename, onDelete, onReplace }) => {
    const upperRef = useRef<HTMLInputElement>(null);
    const fullRef = useRef<HTMLInputElement>(null);
    return (
        <div className="rounded-xl border border-gray-700 bg-gray-900/80 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <div className="font-semibold text-gray-100 truncate">{asset.name}</div>
                    <div className="text-xs text-gray-500">资源组 #{asset.id}{assigned ? ' · 已被角色引用' : ''}</div>
                </div>
                <span className="text-xs rounded bg-gray-700 px-2 py-1">{asset.gender === 'female' ? '女性' : '男性'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
                <div><AssetPreview file={asset.portraitFile} alt={`${asset.name} 上半身`} aspect="aspect-[3/4]"/><div className="text-center text-xs text-gray-400 mt-1">上半身</div></div>
                <div><AssetPreview file={asset.fullBodyFile} alt={`${asset.name} 全身`} aspect="aspect-[9/16]"/><div className="text-center text-xs text-gray-400 mt-1">全身</div></div>
            </div>
            <div className="flex flex-wrap gap-2">
                <button onClick={onSelect} disabled={!canAssign} className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-40">{canAssign ? '选用这组' : '性别不匹配'}</button>
                <button onClick={onRename} className="rounded bg-gray-700 px-3 py-1.5 text-sm text-white">编辑名称</button>
                <input ref={upperRef} type="file" accept="image/*" className="hidden" onChange={e => { const file = e.target.files?.[0]; if (file) void onReplace('portraitFile', file); e.target.value = ''; }}/>
                <button onClick={() => upperRef.current?.click()} className="rounded bg-gray-700 px-3 py-1.5 text-sm text-white">替换上半身</button>
                <input ref={fullRef} type="file" accept="image/*" className="hidden" onChange={e => { const file = e.target.files?.[0]; if (file) void onReplace('fullBodyFile', file); e.target.value = ''; }}/>
                <button onClick={() => fullRef.current?.click()} className="rounded bg-gray-700 px-3 py-1.5 text-sm text-white">替换全身</button>
                <button onClick={onDelete} disabled={assigned} title={assigned ? '当前仍有角色引用，请先为角色更换立绘' : '删除资源组'} className="rounded bg-red-900 px-3 py-1.5 text-sm text-white disabled:opacity-40">删除</button>
            </div>
        </div>
    );
};

interface Props {
    targetCharacter: Character;
    onClose: () => void;
}

const PortraitLibraryModal: React.FC<Props> = ({ targetCharacter, onClose }) => {
    const [activeGender, setActiveGender] = useState<PortraitAssetGender>(canonicalizeGender(targetCharacter.gender) === '女性' ? 'female' : 'male');
    const [assets, setAssets] = useState<PortraitAsset[]>([]);
    const [name, setName] = useState('');
    const [upperFile, setUpperFile] = useState<File | null>(null);
    const [fullFile, setFullFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const upperInputRef = useRef<HTMLInputElement>(null);
    const fullInputRef = useRef<HTMLInputElement>(null);
    const autoMale = useSettingsStore(state => state.autoAssignMalePortraits);
    const autoFemale = useSettingsStore(state => state.autoAssignFemalePortraits);
    const setAutoMale = useSettingsStore(state => state.setAutoAssignMalePortraits);
    const setAutoFemale = useSettingsStore(state => state.setAutoAssignFemalePortraits);
    useCharacterStore(state => state.version);
    const allCharacters = useCharacterStore.getState().getAllCharacters();

    const refresh = async () => setAssets(await getAllPortraitAssets());
    useEffect(() => { void refresh().catch(error => useGameStore.getState()._setError(error instanceof Error ? error.message : '加载立绘库失败')); }, []);

    const visibleAssets = useMemo(() => assets.filter(asset => asset.gender === activeGender), [assets, activeGender]);
    const usedBy = (assetId: number) => allCharacters.filter(character => character.portraitAssetId === assetId);
    const targetGender = canonicalizeGender(targetCharacter.gender) === '女性' ? 'female' : 'male';

    const reportError = (error: unknown) => useGameStore.getState()._setError(error instanceof Error ? error.message : String(error));
    const switchGender = (gender: PortraitAssetGender) => {
        if (busy || gender === activeGender) return;
        // Prevent a half-completed upload from being accidentally saved into the other gender library.
        setActiveGender(gender);
        setName(''); setUpperFile(null); setFullFile(null);
        if (upperInputRef.current) upperInputRef.current.value = '';
        if (fullInputRef.current) fullInputRef.current.value = '';
    };

    const handleCreate = async () => {
        if (!name.trim() || !upperFile || !fullFile) {
            reportError(new Error('请填写立绘组名称，并同时选择上半身和全身图片。'));
            return;
        }
        setBusy(true);
        try {
            await addPortraitAsset({ gender: activeGender, name: name.trim(), portraitFile: upperFile, fullBodyFile: fullFile });
            setName(''); setUpperFile(null); setFullFile(null);
            if (upperInputRef.current) upperInputRef.current.value = '';
            if (fullInputRef.current) fullInputRef.current.value = '';
            await refresh();
        } catch (error) { reportError(error); }
        finally { setBusy(false); }
    };

    const handleSelect = async (asset: PortraitAsset) => {
        if (asset.gender !== targetGender) return;
        setBusy(true);
        try {
            await withPortraitAssetMutationLock(async () => {
                const currentAsset = await getPortraitAsset(asset.id);
                if (!currentAsset || currentAsset.gender !== targetGender) throw new Error('所选立绘资源已不存在或性别分类不匹配，请刷新列表。');
                const currentCharacter = useCharacterStore.getState().getAllCharacters().find(item => item.characterId === targetCharacter.characterId);
                if (!currentCharacter) throw new Error('目标角色已不存在，不能分配立绘。');
                await updateCharacterAuthoritatively(currentCharacter.characterId || currentCharacter.name, { portraitAssetId: asset.id }, 'portrait-library:manual-assign', currentCharacter.entityVersion || 0);
                await useCharacterStore.getState()._loadCharacterPortraits();
            });
            onClose();
        } catch (error) { reportError(error); }
        finally { setBusy(false); }
    };

    const handleRename = async (asset: PortraitAsset) => {
        const next = window.prompt('编辑立绘组名称', asset.name);
        if (next === null || !next.trim()) return;
        try { await updatePortraitAsset(asset.id, { name: next.trim() }); await refresh(); }
        catch (error) { reportError(error); }
    };

    const handleReplace = async (asset: PortraitAsset, field: 'portraitFile' | 'fullBodyFile', file: File) => {
        try { await updatePortraitAsset(asset.id, { [field]: file }); await refresh(); await useCharacterStore.getState()._loadCharacterPortraits(); }
        catch (error) { reportError(error); }
    };

    const handleDelete = async (asset: PortraitAsset) => {
        const references = usedBy(asset.id);
        if (references.length) {
            reportError(new Error(`该立绘组仍被 ${references.map(c => c.name).join('、')} 引用。请先为这些角色更换立绘，再删除资源组。`));
            return;
        }
        if (!window.confirm(`确定删除立绘组“${asset.name}”吗？此操作只删除素材库资源，不删除任何角色。`)) return;
        try { await deletePortraitAsset(asset.id); await refresh(); }
        catch (error) { reportError(error); }
    };

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-3" role="dialog" aria-modal="true" aria-label="男女立绘资源库">
            <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-950 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 p-4">
                    <div><h2 className="text-xl font-bold text-white">独立立绘资源库</h2><p className="mt-1 text-xs text-gray-400">角色只引用资源 ID；删除角色不会删除这里的立绘文件。</p></div>
                    <button onClick={onClose} className="rounded bg-gray-800 px-3 py-2 text-gray-200">关闭</button>
                </div>
                <div className="flex flex-wrap items-center gap-3 border-b border-gray-800 p-3">
                    <button disabled={busy} onClick={() => switchGender('male')} className={`rounded px-4 py-2 text-sm ${activeGender === 'male' ? 'bg-sky-700 text-white' : 'bg-gray-800 text-gray-300'}`}>男性立绘库</button>
                    <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={autoMale} onChange={e => setAutoMale(e.target.checked)} />自动从男性库分配给新男性 NPC</label>
                    <button disabled={busy} onClick={() => switchGender('female')} className={`rounded px-4 py-2 text-sm ${activeGender === 'female' ? 'bg-pink-700 text-white' : 'bg-gray-800 text-gray-300'}`}>女性立绘库</button>
                    <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={autoFemale} onChange={e => setAutoFemale(e.target.checked)} />自动从女性库分配给新女性 NPC</label>
                </div>
                <div className="flex-grow space-y-4 overflow-y-auto p-4">
                    <div className="rounded-lg border border-gray-800 bg-gray-900/60 p-3 space-y-3">
                        <div className="font-semibold text-gray-100">上传新的{activeGender === 'female' ? '女性' : '男性'}立绘组</div>
                        <input value={name} onChange={e => setName(e.target.value)} placeholder="立绘组名称，例如：女性角色 A" className="w-full rounded border border-gray-700 bg-gray-950 p-2 text-sm text-white" />
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="text-sm text-gray-300">上半身图片<input ref={upperInputRef} type="file" accept="image/*" onChange={e => setUpperFile(e.target.files?.[0] || null)} className="mt-1 block w-full text-xs" /></label>
                            <label className="text-sm text-gray-300">全身图片<input ref={fullInputRef} type="file" accept="image/*" onChange={e => setFullFile(e.target.files?.[0] || null)} className="mt-1 block w-full text-xs" /></label>
                        </div>
                        <button onClick={handleCreate} disabled={busy || !name.trim() || !upperFile || !fullFile} className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40">{busy ? '处理中...' : '上传并保存整组立绘'}</button>
                    </div>
                    {targetCharacter && <div className="text-sm text-gray-400">当前角色：{targetCharacter.name}（{targetGender === 'female' ? '女性' : '男性'}）{targetGender !== activeGender ? '。切换到匹配性别的库后才能选用。' : '。点击“选用这组”即可绑定。'}</div>}
                    {visibleAssets.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visibleAssets.map(asset => {
                        const assigned = usedBy(asset.id).length > 0;
                        return <AssetCard key={asset.id} asset={asset} assigned={assigned} canAssign={asset.gender === targetGender && !busy} onSelect={() => void handleSelect(asset)} onRename={() => void handleRename(asset)} onDelete={() => void handleDelete(asset)} onReplace={(field, file) => handleReplace(asset, field, file)} />;
                    })}</div> : <div className="rounded-lg border border-dashed border-gray-700 p-8 text-center text-sm text-gray-500">这个分类还没有立绘组。上传时需要同时提供上半身与全身图片。</div>}
                </div>
            </div>
        </div>
    );
};

export default PortraitLibraryModal;
