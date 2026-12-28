import React, { useState, useMemo } from 'react';
import { Item, EquipmentSlot, ItemType, ItemCategory, DamageType } from '../types';
import EditableNameButton from './EditableNameButton';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useRelationStore } from '../stores/useRelationStore';
import { canQuickGiftBetween } from '../domain/itemTransferPolicy';
import * as actionHandler from '../services/actionHandler';
import { isFemaleSex } from '../services/genderUtils';

interface InventoryScreenProps {
    onClose: () => void;
    equipmentSlotFilter?: EquipmentSlot;
    onEquip?: (item: Item) => void | Promise<unknown>;
    ownerCharacterId?: string | null;
}

const RARITY_STYLES: { [key: number]: string } = {
    1: 'border-gray-400 text-gray-800 bg-gray-200 hover:bg-gray-300', // 白色
    2: 'border-blue-500 text-white bg-blue-600 hover:bg-blue-500',   // 蓝色
    3: 'border-yellow-400 text-black bg-yellow-400 hover:bg-yellow-300', // 金色
    4: 'border-purple-500 text-white bg-purple-600 hover:bg-purple-500', // 紫色
    5: 'border-red-500 text-white bg-red-600 hover:bg-red-500',     // 红色
};

const SLOT_TO_TYPE_MAP: Record<EquipmentSlot, ItemType[]> = {
    [EquipmentSlot.LEFT_HAND]: [ItemType.SINGLE_HANDED_WEAPON],
    [EquipmentSlot.RIGHT_HAND]: [ItemType.SINGLE_HANDED_WEAPON],
    [EquipmentSlot.CLOTHES]: [ItemType.CLOTHES],
    [EquipmentSlot.SHOES]: [ItemType.SHOES],
    [EquipmentSlot.RING]: [ItemType.RING],
    [EquipmentSlot.NECKLACE]: [ItemType.NECKLACE],
    [EquipmentSlot.SPECIAL]: [ItemType.SPECIAL_EQUIPMENT],
    [EquipmentSlot.LINGERIE]: [ItemType.LINGERIE],
    [EquipmentSlot.STOCKINGS]: [ItemType.STOCKINGS],
    [EquipmentSlot.TECHNIQUE]: [],
    [EquipmentSlot.SPIRIT_TECHNIQUE]: [],
    [EquipmentSlot.SKILL_1]: [],
    [EquipmentSlot.SKILL_2]: [],
    [EquipmentSlot.SKILL_3]: [],
    [EquipmentSlot.SKILL_4]: [],
    [EquipmentSlot.SKILL_5]: [],
    [EquipmentSlot.ULTIMATE_1]: [],
    [EquipmentSlot.ULTIMATE_2]: [],
};

const StatDisplay: React.FC<{ label: string, value?: number }> = ({ label, value }) => {
    if (value === undefined || value === 0) return null;
    return (
        <div className="flex justify-between text-sm">
            <span className="text-gray-400">{label}</span>
            <span className="font-mono text-white">+{value.toFixed(0)}</span>
        </div>
    );
};

const ItemDetailView: React.FC<{
    item: Item;
    onBack: () => void;
    onRename?: (itemId: string, newName: string) => Promise<boolean>;
    onEquip?: (item: Item) => void | Promise<unknown>;
    ownerCharacterId?: string | null;
    isSystemPool?: boolean;
}> = ({ item, onBack, onRename, onEquip, ownerCharacterId = null, isSystemPool = false }) => {
    const [isSelling, setIsSelling] = useState(false);
    const [isPoolAction, setIsPoolAction] = useState(false);
    const [poolMessage, setPoolMessage] = useState('');
    const [poolRecipient, setPoolRecipient] = useState('__protagonist__');
    const [isCrafting, setIsCrafting] = useState(false);
    const [craftMessage, setCraftMessage] = useState('');
    const rosterVersion = useCharacterStore(state => state.version);
    const protagonistId = useCharacterStore(state => state.protagonistId);
    const equipmentOwner = useMemo(() => useCharacterStore.getState().getAllCharacters()
        .find(character => character.characterId === (ownerCharacterId || protagonistId)) || null,
        [ownerCharacterId, protagonistId, rosterVersion]);
    const relationEdges = useRelationStore(state => state.edges);
    const recipients = useMemo(() => {
        const all = useCharacterStore.getState().getAllCharacters();
        const sender = ownerCharacterId
            ? all.find(character => character.characterId === ownerCharacterId)
            : all.find(character => character.characterId === protagonistId);
        if (!sender) return [];
        return all.filter(character => character.characterId && character.characterId !== ownerCharacterId
            && character.characterId !== protagonistId
            && canQuickGiftBetween(sender, character, (() => {
                const edge = useRelationStore.getState().getEdge(sender.name, character.name);
                return edge ? { met: edge.met, senderLinked: (sender.affinities || []).some(row => row.targetName === character.name), recipientLinked: (character.affinities || []).some(row => row.targetName === sender.name) } : undefined;
            })()));
    }, [rosterVersion, ownerCharacterId, protagonistId, relationEdges]);
    const canGiftToProtagonist = useMemo(() => {
        if (!ownerCharacterId || !protagonistId) return false;
        const all = useCharacterStore.getState().getAllCharacters();
        const sender = all.find(character => character.characterId === ownerCharacterId);
        const protagonist = all.find(character => character.characterId === protagonistId);
        const edge = sender && protagonist ? useRelationStore.getState().getEdge(sender.name, protagonist.name) : undefined;
        return canQuickGiftBetween(sender, protagonist, edge && sender && protagonist ? {
            met: edge.met, senderLinked: (sender.affinities || []).some(row => row.targetName === protagonist.name),
            recipientLinked: (protagonist.affinities || []).some(row => row.targetName === sender.name),
        } : undefined);
    }, [rosterVersion, ownerCharacterId, protagonistId, relationEdges]);
    const [transferTarget, setTransferTarget] = useState(ownerCharacterId ? '__protagonist__' : '');
    const [isTransferring, setIsTransferring] = useState(false);
    const [transferMessage, setTransferMessage] = useState('');

    const femaleOnlyEquipAllowed = item.femaleOnly !== true || isFemaleSex(equipmentOwner?.gender);
    const canEquip = onEquip && femaleOnlyEquipAllowed && (
        item.category === ItemCategory.WEAPON ||
        item.category === ItemCategory.ARMOR ||
        item.category === ItemCategory.ACCESSORY ||
        item.category === ItemCategory.SPECIAL ||
        item.category === ItemCategory.EROTIC_ATTIRE
    );

    const handleTransfer = async () => {
        if (!transferTarget || isTransferring) return;
        setIsTransferring(true);
        setTransferMessage('');
        try {
            await actionHandler.transferItem(item.id, ownerCharacterId, transferTarget === '__protagonist__' ? null : transferTarget);
            onBack();
        } catch (error) {
            setTransferMessage(error instanceof Error ? error.message : '转交失败。');
        } finally {
            setIsTransferring(false);
        }
    };

    const handleRecycle = async () => {
        if (isPoolAction) return;
        setIsPoolAction(true); setPoolMessage('');
        try { await actionHandler.recycleItem(item.id, ownerCharacterId || null); onBack(); }
        catch (error) { setPoolMessage(error instanceof Error ? error.message : '回收失败。'); }
        finally { setIsPoolAction(false); }
    };

    const handleSystemGrant = async () => {
        if (isPoolAction) return;
        setIsPoolAction(true); setPoolMessage('');
        try { await actionHandler.grantSystemItem(item.id, poolRecipient === '__protagonist__' ? null : poolRecipient); onBack(); }
        catch (error) { setPoolMessage(error instanceof Error ? error.message : '系统发放失败。'); }
        finally { setIsPoolAction(false); }
    };

    const handleSystemCleanup = async () => {
        if (isPoolAction) return;
        if (!window.confirm(`确定永久清理“${item.name}”？此操作不会放入回收站，且无法通过普通回收恢复。`)) return;
        setIsPoolAction(true); setPoolMessage('');
        try { await actionHandler.cleanupSystemItem(item.id); onBack(); }
        catch (error) { setPoolMessage(error instanceof Error ? error.message : '永久清理失败。'); }
        finally { setIsPoolAction(false); }
    };

    const handleCraft = async () => {
        const crafterId = ownerCharacterId || protagonistId;
        if (!crafterId || isCrafting) return;
        setIsCrafting(true);
        setCraftMessage('');
        try {
            const product = await actionHandler.craftItem(crafterId, item.id, crypto.randomUUID());
            setCraftMessage(`制造完成：${product.name}（已放入制造者背包）`);
        } catch (error) {
            setCraftMessage(error instanceof Error ? error.message : '制造失败，未完成结算。');
        } finally {
            setIsCrafting(false);
        }
    };

    const canCraft = (item.type === ItemType.PROFESSION_BOOK || item.type === ItemType.SKILL_BOOK)
        && !!item.effects && typeof item.effects === 'object'
        && !!(item.effects as Record<string, unknown>).craftingRecipe;

    const handleSell = async () => {
        if (isSelling) return;
        setIsSelling(true);
        try {
            const sold = await actionHandler.sellItem(item.id);
            if (sold) onBack();
        } finally {
            setIsSelling(false);
        }
    };

    return (
        <div className="flex-grow p-6 overflow-y-auto animate-fade-in flex flex-col">
            <div className="flex-shrink-0">
                <button onClick={onBack} className="mb-4 text-indigo-400 hover:text-indigo-300">&larr; 返回物品栏</button>
            </div>
            <div className="flex-grow space-y-4">
                 <div className="flex items-start justify-between">
                     <div className={`px-4 py-2 rounded-lg font-bold text-2xl ${RARITY_STYLES[item.grade.rarityTier] || RARITY_STYLES[1]}`}>
                         {onRename ? <EditableNameButton initialName={item.name} onSave={(newName) => onRename(item.id, newName)} /> : item.name}
                     </div>
                     <span className={`px-3 py-1 rounded-full text-sm font-semibold border-2 ${RARITY_STYLES[item.grade.rarityTier] || RARITY_STYLES[1]}`}>{item.grade.name}</span>
                 </div>
                 <div>
                    <h3 className="text-lg font-semibold text-indigo-300 mb-2 border-b border-gray-700 pb-1">物品信息</h3>
                    <div className="p-3 bg-gray-900/50 rounded-lg grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                        <div><dt className="font-medium text-gray-400">物品类别</dt><dd className="text-gray-200">{item.type}</dd></div>
                        <div><dt className="font-medium text-gray-400">价值</dt><dd className="text-yellow-300 font-mono">{item.value.toFixed(0)}</dd></div>
                        {item.damageType && <div><dt className="font-medium text-gray-400">伤害类型</dt><dd className="text-gray-200">{item.damageType}</dd></div>}
                        {item.femaleOnly === true && <div><dt className="font-medium text-gray-400">使用资格</dt><dd className="font-semibold text-pink-300">女性专属（不影响持有与转交）</dd></div>}
                    </div>
                 </div>
                 {Object.keys(item.stats).length > 0 && (
                    <div>
                         <h3 className="text-lg font-semibold text-indigo-300 mb-2 border-b border-gray-700 pb-1">属性加成</h3>
                         <div className="p-3 bg-gray-900/50 rounded-lg space-y-1">
                            <StatDisplay label="物理杀伤力" value={item.stats.physicalDamage} />
                            <StatDisplay label="能量杀伤力" value={item.stats.energyDamage} />
                            <StatDisplay label="精神杀伤力" value={item.stats.mentalDamage} />
                            <StatDisplay label="外伤害减免" value={item.stats.externalDamageReduction} />
                            <StatDisplay label="内伤害减免" value={item.stats.internalDamageReduction} />
                            <StatDisplay label="身法闪避" value={item.stats.dodgeRate} />
                            <StatDisplay label="命中" value={item.stats.hitRate} />
                         </div>
                    </div>
                 )}
                 <div>
                    <h3 className="text-lg font-semibold text-indigo-300 mb-2 border-b border-gray-700 pb-1">物品简介</h3>
                    <p className="text-gray-300 leading-relaxed whitespace-pre-wrap">{item.description}</p>
                 </div>
            </div>
            <div className="flex-shrink-0 mt-6 space-y-3">
                {!isSystemPool && <div className="flex flex-wrap items-center gap-2">
                    <select value={transferTarget} onChange={event => setTransferTarget(event.target.value)} className="min-w-0 flex-1 bg-gray-900 border border-gray-600 text-gray-200 rounded px-3 py-2">
                        <option value="">选择接收容器</option>
                        {canGiftToProtagonist && <option value="__protagonist__">主角背包</option>}
                        {recipients.map(character => (
                            <option key={character.characterId} value={character.characterId}>{character.name}的个人背包</option>
                        ))}
                    </select>
                    <button type="button" onClick={handleTransfer} disabled={!transferTarget || isTransferring} className="px-4 py-2 rounded bg-indigo-600 text-white disabled:opacity-40">{isTransferring ? '转交中…' : '转交'}</button>
                </div>}
                {transferMessage && <p className="text-xs text-red-300">{transferMessage}</p>}
                {!isSystemPool && canCraft && <div className="space-y-2">
                    <button type="button" onClick={handleCraft} disabled={isCrafting} className="w-full text-center py-3 px-4 bg-indigo-600 text-white rounded-md hover:bg-indigo-500 transition-colors font-semibold disabled:opacity-50">{isCrafting ? '制造结算中…' : '使用配方 / 设计图制造'}</button>
                    {craftMessage && <p role="status" className={craftMessage.startsWith('制造完成：') ? 'text-sm text-green-300' : 'text-sm text-red-300'}>{craftMessage}</p>}
                </div>}
                {isSystemPool ? <div className="space-y-2">
                    <label className="block text-sm text-gray-300">发放给
                        <select value={poolRecipient} onChange={event => setPoolRecipient(event.target.value)} className="ml-2 bg-gray-900 border border-gray-600 rounded px-2 py-2">
                            <option value="__protagonist__">主角背包</option>
                            {useCharacterStore.getState().getAllCharacters().filter(character => character.characterId && character.characterId !== protagonistId && character.lifeStatus !== 'deceased').map(character => <option key={character.characterId} value={character.characterId}>{character.name}的个人背包</option>)}
                        </select>
                    </label>
                    <div className="flex gap-2">
                        <button type="button" onClick={handleSystemGrant} disabled={isPoolAction} className="flex-1 py-3 px-4 bg-indigo-600 text-white rounded disabled:opacity-50">{isPoolAction ? '处理中…' : '发放物品'}</button>
                        <button type="button" onClick={handleSystemCleanup} disabled={isPoolAction} className="flex-1 py-3 px-4 bg-red-700 text-white rounded disabled:opacity-50">永久清理</button>
                    </div>
                </div> : <div className="flex gap-4">
                <button type="button" onClick={handleRecycle} disabled={isPoolAction} className="py-3 px-4 bg-slate-600 text-white rounded disabled:opacity-50">{isPoolAction ? '处理中…' : '回收到系统池'}</button>
                {canEquip && <button onClick={() => onEquip && onEquip(item)} className="flex-1 text-center py-3 px-4 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors font-semibold">装备</button>}
                {item.category === ItemCategory.CONSUMABLE && <button className="flex-1 text-center py-3 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-semibold disabled:opacity-50" disabled>使用</button>}
                {!ownerCharacterId && <button onClick={handleSell} disabled={isSelling} className="flex-1 text-center py-3 px-4 bg-yellow-600 text-black rounded-md hover:bg-yellow-500 transition-colors font-semibold disabled:opacity-50 disabled:cursor-wait">{isSelling ? '结算中…' : '出售'}</button>}
                </div>}
                {poolMessage && <p role="status" className="text-sm text-red-300">{poolMessage}</p>}
            </div>
        </div>
    );
};

const InventoryScreen: React.FC<InventoryScreenProps> = ({ onClose, equipmentSlotFilter, onEquip, ownerCharacterId = null }) => {
    const protagonistId = useCharacterStore(state => state.protagonistId);
    const globalInventory = useInventoryStore(state => state.inventory);
    const personalInventories = useCharacterInventoryStore(state => state.inventories);
    const systemInventory = useSystemInventoryStore(state => state.inventory);
    const [activeContainer, setActiveContainer] = useState<'player' | 'system'>('player');
    const isSystemPool = !ownerCharacterId && !equipmentSlotFilter && activeContainer === 'system';
    const inventory = isSystemPool ? systemInventory : ownerCharacterId && ownerCharacterId !== protagonistId ? personalInventories[ownerCharacterId] || [] : globalInventory;
    const [selectedItem, setSelectedItem] = useState<Item | null>(null);
    const [equipError, setEquipError] = useState('');

    const filteredInventory = useMemo(() => {
        if (!equipmentSlotFilter) {
            return inventory;
        }
        const allowedTypes = SLOT_TO_TYPE_MAP[equipmentSlotFilter];
        // Erotic attire has two distinct female-NPC-only slots; keep each picker exact.
        return inventory.filter(item => allowedTypes.includes(item.type));
    }, [inventory, equipmentSlotFilter]);

    const handleEquipAndClose = async (item: Item) => {
        if (!onEquip) return;
        setEquipError('');
        try {
            await onEquip(item);
            onClose();
        } catch (error) {
            setEquipError(error instanceof Error ? error.message : String(error));
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-40 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700">
                    <div><h2 className="text-2xl font-bold text-indigo-300">{equipmentSlotFilter ? `选择装备 - ${equipmentSlotFilter}` : isSystemPool ? '系统物品池' : '物品栏'}</h2>{!equipmentSlotFilter && !ownerCharacterId && <div className="mt-2 flex gap-2"><button type="button" onClick={() => { setActiveContainer('player'); setSelectedItem(null); }} className={`px-3 py-1 rounded ${!isSystemPool ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>主角背包</button><button type="button" onClick={() => { setActiveContainer('system'); setSelectedItem(null); }} className={`px-3 py-1 rounded ${isSystemPool ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>系统物品池</button></div>}</div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                
                {selectedItem ? (
                    <>
                    {equipError && <p role="alert" className="mx-6 mt-4 rounded border border-red-700 bg-red-950/50 p-3 text-sm text-red-200">装备失败：{equipError}</p>}
                    <ItemDetailView 
                        item={selectedItem} 
                        onBack={() => setSelectedItem(null)} 
                        onRename={ownerCharacterId || isSystemPool ? undefined : actionHandler.renameItem}
                        onEquip={onEquip ? handleEquipAndClose : undefined}
                        ownerCharacterId={isSystemPool ? null : ownerCharacterId && ownerCharacterId !== protagonistId ? ownerCharacterId : null}
                        isSystemPool={isSystemPool}
                    />
                    </>
                ) : (
                    <div className="flex-grow p-6 overflow-y-auto">
                        {filteredInventory.length > 0 ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {filteredInventory.map(item => (
                                    <button 
                                        key={item.id} 
                                        onClick={() => { setEquipError(''); setSelectedItem(item); }}
                                        className={`p-3 rounded-lg font-semibold shadow-md transition-transform transform hover:scale-105 h-24 flex items-center justify-center text-center border-2 ${RARITY_STYLES[item.grade.rarityTier] || RARITY_STYLES[1]}`}
                                    >
                                        <span className="flex min-w-0 flex-col items-center gap-1"><span className="max-w-full truncate">{item.name}</span>{item.femaleOnly === true && <span className="rounded bg-pink-950/60 px-2 py-0.5 text-[10px] leading-tight text-pink-200">女性专属</span>}</span>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500">
                                <p>{equipmentSlotFilter ? '没有可装备的物品。' : '物品栏是空的。'}</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default InventoryScreen;
