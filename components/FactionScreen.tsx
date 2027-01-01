import React, { useEffect, useMemo, useState } from 'react';
import { Faction, Country } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { appendEconomyLedger } from '../domain/economy';
import { allWorldFactions, findWorldRegion, moveWorldRegionSubtree, renameWorldRegion, removeWorldRegionSubtree } from '../domain/worldTerritory';
import { useInteractionStore } from '../stores/useInteractionStore';
import CharacterScreen from './CharacterScreen';
import FactionOrganizationEditor from './FactionOrganizationEditor';
import FactionOrganizationOverviewPanel from './FactionOrganizationOverviewPanel';
import { FactionAdmissionPanel } from './FactionAdmissionPanel';
import { FactionAdmissionReviewPanel } from './FactionAdmissionReviewPanel';
import TerritorialGovernancePanel from './TerritorialGovernancePanel';
import FactionMemberCohortPanel from './FactionMemberCohortPanel';
import FactionUnitCohortPanel from './FactionUnitCohortPanel';
import ProfessionDefinitionLibraryPanel from './ProfessionDefinitionLibraryPanel';
import TechniqueLibraryPanel from './TechniqueLibraryPanel';
import type { TechniqueDefinitionRecord } from '../domain/techniqueLibraryRules';
import { ensureFactionTechniqueCatalogsCanonical, addFactionTechniqueDefinitionToCatalog, removeFactionTechniqueFromCatalog } from '../services/factionTechniqueCatalogService';
import '../domain/v441ModelExtensions';
import '../domain/v444ModelExtensions';
import { deriveFactionRosterLayers } from '../domain/factionIdentityRules';
import { deleteFactionOrganization, moveFactionOrganization } from '../services/factionIdentityService';
import { executeAuthoritativeMutation } from '../services/authoritativeMutation';
import * as actionHandler from '../services/actionHandler';
import { applyToFaction, studyFactionOffer } from '../services/factionAcademyService';
import { purchaseFactionLibraryBook } from '../services/factionLibraryService';
import { hireCharacterViaLcse } from '../services/lcse/professionHireEntry';
import { createDefaultFactionLearningOffers, createDefaultFactionTechniqueOffers, createDefaultFactionAdmissionPolicy, describeFactionAdmissionPolicy, inferFactionOrganizationType, validateFactionHierarchy, splitLegacyFactionCatalogs, isFactionTechniqueOffer, resolveFactionAdmission } from '../domain/factionAcademyRules';
import { createDefaultFactionMembershipPolicy } from '../domain/factionMembershipRules';
import '../domain/v416ModelExtensions';
import { createDefaultFactionLibraryOffers } from '../domain/factionLibraryRules';
import { createDefaultFactionJobOpenings } from '../domain/professionRules';
import type { FactionOrganizationType } from '../domain/v213ModelExtensions';
import '../domain/v213ModelExtensions';
import '../domain/v217ModelExtensions';
import { createInitialFactionSnapshot, INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY, INITIAL_WORLD_SETUP_SETTINGS_KEY, INITIAL_WORLD_TEMPLATE_LIBRARY_KEY, revokeInitialFactionSnapshotBinding } from '../domain/factionSnapshotRules';
import { idbStorage } from '../services/persistentStorage';

interface FactionScreenProps {
    onClose: () => void;
}

type FlatFaction = Faction & { regionPath: string; countryId: string; cityId: string; countryName: string; cityName: string };

// Single-flight guard for the mount-time additive migration and its canonical catalog pass.
// Store updates from the migration re-render this screen; without this guard the effect
// could start a second authoritative mutation while the first one is still committing.
let factionScreenMigrationInFlight: Promise<void> | null = null;

const FactionScreen: React.FC<FactionScreenProps> = ({ onClose }) => {
    const countries = useWorldStore(s => s.countries);
    const techniqueLibrary = useWorldStore(s => s.techniqueLibrary || []);
    const characterVersion = useCharacterStore(s => s.version);
    const { getAllCharacters } = useCharacterStore.getState();
    const allCharacters = useMemo(() => getAllCharacters(), [characterVersion]);
    const { toggleStoryInteractionTarget, storyInteractionTargets } = useInteractionStore();

    const [selectedFaction, setSelectedFaction] = useState<FlatFaction | null>(null);
    const [professionLibraryVisible, setProfessionLibraryVisible] = useState(false);
    const [factionTechniquePickerVisible, setFactionTechniquePickerVisible] = useState(false);
    const [factionTechniqueLibraryVisible, setFactionTechniqueLibraryVisible] = useState(false);
    const [snapshotBusy, setSnapshotBusy] = useState(false);
    const [editingFaction, setEditingFaction] = useState<FlatFaction | null>(null);
    const [panelChar, setPanelChar] = useState<string | null>(null);
    const [remotePrompt, setRemotePrompt] = useState('');
    const [remoteTarget, setRemoteTarget] = useState<string | null>(null);
    const [jobSkillSelections, setJobSkillSelections] = useState<Record<string, string>>({});
    const [factionManagementBusy, setFactionManagementBusy] = useState(false);
    const [factionManagementMessage, setFactionManagementMessage] = useState('');
    const [factionDestination, setFactionDestination] = useState('');

    // One-time additive migration for AI-generated and legacy factions. Existing
    // user-authored courses and admission policies are never overwritten.
    useEffect(() => {
        if (!countries?.length || factionScreenMigrationInFlight) return;
        let changed = false;
        const migrateFaction = (faction: Faction): Faction => {
            const hasLegacyTechniqueRows = (faction.learningOffers || []).some(isFactionTechniqueOffer);
            const rawOwnerName = typeof (faction as any).owner === 'string' ? (faction as any).owner.trim() : '';
            const rawControllerName = typeof (faction as any).controller === 'string' ? (faction as any).controller.trim() : '';
            const ownerMatches = rawOwnerName && !faction.ownerCharacterId ? getAllCharacters().filter(character => character.name.trim() === rawOwnerName) : [];
            const controllerMatches = rawControllerName && !faction.controllerCharacterId ? getAllCharacters().filter(character => character.name.trim() === rawControllerName) : [];
            const legacyLeaderMatches = faction.leader && !faction.controllerCharacterId && !faction.leaderCharacterId && !rawControllerName
                ? getAllCharacters().filter(character => character.name.trim() === faction.leader.trim()) : [];
            const legacyLeaderAssignment = (faction.roleAssignments || []).find(row => row.roleKind === 'leader');
            const hasMigratableLegacyLeader = !!faction.leaderCharacterId || legacyLeaderMatches.length === 1 || !!legacyLeaderAssignment || ownerMatches.length === 1 || controllerMatches.length === 1;
            const hasLegacyGenericJob = (faction.jobOpenings || []).length === 1 && /:job:foundation$/u.test(faction.jobOpenings![0].id || '') && faction.jobOpenings![0].source !== 'manual';
            const organizationType = faction.organizationType || inferFactionOrganizationType(faction.name || '');
            const idPrefix = (faction.id || faction.name || 'organization').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'organization';
            const split = splitLegacyFactionCatalogs(faction);
            const worldState = useWorldStore.getState();
            const forceCultivation = worldState.cultivationWorldEnabled ?? Object.keys(worldState.cultivationSystemMap || {}).length > 0;
            const generatedTechniqueOffers = createDefaultFactionTechniqueOffers({ idPrefix, organizationType, factionName: faction.name || '组织', factionDescription: faction.description || '', factionTier: faction.tier || 1, forceCultivation });
            const existingTechniqueOffers = split.techniqueOffers;
            const existingTechniqueKeys = new Set(existingTechniqueOffers.map(row => `${row.category}:${row.subCategory}`));
            const techniqueOffers = [...existingTechniqueOffers, ...generatedTechniqueOffers.filter(row => !existingTechniqueKeys.has(`${row.category}:${row.subCategory}`))];
            const generatedLearningOffers = createDefaultFactionLearningOffers({ idPrefix, organizationType, factionName: faction.name || '组织', factionDescription: faction.description || '' });
            const learningOffers = split.learningOffers.length ? split.learningOffers : generatedLearningOffers;
            const generatedLibraryOffers = createDefaultFactionLibraryOffers({ idPrefix, learningOffers: [...learningOffers, ...techniqueOffers] });
            const existingLibraryOffers = faction.libraryOffers || [];
            const libraryKeys = new Set(existingLibraryOffers.map(row => row.sourceOfferId || row.abilityId));
            const libraryOffers = [...existingLibraryOffers, ...generatedLibraryOffers.filter(row => !libraryKeys.has(row.sourceOfferId || row.abilityId))];
            const hasTechniqueGaps = techniqueOffers.length !== (faction.techniqueOffers || []).length;
            const hasLibraryGaps = libraryOffers.length !== existingLibraryOffers.length;
            if (faction.organizationType && faction.learningOffers && faction.techniqueOffers && !hasLegacyTechniqueRows && faction.admissionPolicy && faction.libraryOffers && faction.jobOpenings && !hasLegacyGenericJob && !hasMigratableLegacyLeader && !hasTechniqueGaps && !hasLibraryGaps) return faction;
            changed = true;
            const isBranch = /分会|分部|支部|地方部/u.test(faction.name || '');
            const administrativeLevel = faction.administrativeLevel || (/总部/u.test(faction.name || '') ? 5 : isBranch ? 1 : 3);
            const migratedControllerId = faction.controllerCharacterId || faction.leaderCharacterId || legacyLeaderAssignment?.characterId || (controllerMatches.length === 1 ? controllerMatches[0].characterId : undefined) || (legacyLeaderMatches.length === 1 ? legacyLeaderMatches[0].characterId : undefined);
            const migratedOwnerId = faction.ownerCharacterId || (ownerMatches.length === 1 ? ownerMatches[0].characterId : undefined);
            const legacyJobs = faction.jobOpenings || [];
            const generatedJobs = createDefaultFactionJobOpenings({ idPrefix, organizationType, factionName: faction.name || '组织', factionDescription: faction.description || '', factionTier: faction.tier || 1 });
            const hasContractsOnLegacyJob = hasLegacyGenericJob && getAllCharacters().some(character => (character.professions || []).some(profession => profession.employerFactionId === faction.id && profession.jobOpeningId === legacyJobs[0].id && profession.contractStatus !== 'terminated'));
            const jobOpenings = !legacyJobs.length ? generatedJobs : hasLegacyGenericJob
                ? (hasContractsOnLegacyJob ? [{ ...legacyJobs[0], active: false, openingsRemaining: 0, source: 'manual' as const }, ...generatedJobs] : generatedJobs)
                : legacyJobs;
            return { ...faction, organizationType, administrativeLevel, leader: migratedControllerId ? '' : (faction.leader || ''), leaderCharacterId: undefined, controllerCharacterId: migratedControllerId, ownerCharacterId: migratedOwnerId, owner: migratedOwnerId ? undefined : (faction as any).owner, controller: migratedControllerId ? undefined : (faction as any).controller,
                admissionPolicy: faction.admissionPolicy || createDefaultFactionAdmissionPolicy({ organizationType, factionName: faction.name || '组织', tier: faction.tier || 1, administrativeLevel }),
                learningOffers, techniqueOffers, libraryOffers,
                jobOpenings,
                applications: faction.applications || [], enrollments: faction.enrollments || [], memberCharacterIds: faction.memberCharacterIds || [],
            };
        };
        const migrated = countries.map(country => ({
            ...country,
            ...(Array.isArray(country.factions) ? { factions: country.factions.map(migrateFaction) } : {}),
            cities: (country.cities || []).map(city => ({
                ...city,
                factions: (city.factions || []).map(migrateFaction),
            })),
        }));
        const task = (async () => {
            if (changed) await commitMapEdit('组织数据兼容迁移', migrated);
            await ensureFactionTechniqueCatalogsCanonical();
        })();
        factionScreenMigrationInFlight = task;
        void task
            .catch(error => useGameStore.getState()._setError(error instanceof Error ? error.message : String(error)))
            .finally(() => {
                if (factionScreenMigrationInFlight === task) factionScreenMigrationInFlight = null;
            });
    }, [countries, characterVersion, techniqueLibrary]);

    const allFactions: FlatFaction[] = useMemo(() => {
        return (countries || []).flatMap((country: Country) => [
            ...(country.factions || []).map(faction => ({ ...faction, countryId: country.id, cityId: '', countryName: country.name, cityName: country.name, regionPath: country.name })),
            ...(country.cities || []).flatMap(city => (city.factions || []).map(faction => ({ ...faction, countryId: country.id, cityId: city.id, countryName: country.name, cityName: city.name, regionPath: `${country.name} / ${city.name}` }))),
        ]);
    }, [countries]);

    // 树：顶层区域 → 子城 → 势力
    const tree = countries || [];
    const setCountries = useWorldStore.getState()._internal_setCountries;
    const commitMapEdit = async (label: string, next: typeof countries) => {
        const snapshot = next || [];
        const serialized = JSON.stringify(snapshot);
        let hash = 2166136261;
        for (let index = 0; index < serialized.length; index += 1) { hash ^= serialized.charCodeAt(index); hash = Math.imul(hash, 16777619); }
        const snapshotHash = (hash >>> 0).toString(16).padStart(8, '0');
        const worldVersion = useGameStore.getState().worldVersion || 0;
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'world.countries.set',
            actorId: protagonist?.characterId || 'system', targetId: null,
            commandId: `world-map-edit:${label}:${worldVersion}:${snapshotHash}`,
            origin: `faction-map:${label}`,
            parameters: { label, snapshotHash, countryCount: snapshot.length,
                cityCount: snapshot.reduce((sum, country) => sum + (country.cities || []).length, 0),
                factionIds: snapshot.flatMap(country => [...(country.factions || []).map(faction => faction.id), ...(country.cities || []).flatMap(city => (city.factions || []).map(faction => faction.id))]).sort() },
            beforeExecute: async () => { await setCountries(snapshot); },
            mutate: () => {
                const committed = useWorldStore.getState().countries || [];
                const countryIds = committed.map(country => country.id);
                const cityIds = committed.flatMap(country => (country.cities || []).map(city => city.id));
                const factionIds = committed.flatMap(country => [...(country.factions || []).map(faction => faction.id), ...(country.cities || []).flatMap(city => (city.factions || []).map(faction => faction.id))]);
                if (new Set(countryIds).size !== countryIds.length || new Set(cityIds).size !== cityIds.length || new Set(factionIds).size !== factionIds.length) {
                    throw new Error(`${label}后发现重复 CountryId、CityId 或 FactionId，已回滚。`);
                }
                return undefined;
            },
        });
    };
    const updateInitialFactionSnapshot = async (factionId: string) => {
        if (snapshotBusy) return;
        setSnapshotBusy(true);
        try {
            const liveCountries = useWorldStore.getState().countries || [];
            const liveFaction = allWorldFactions(liveCountries).find(row => row.id === factionId);
            if (!liveFaction) { setAcademyMessage('势力不存在，无法创建初始快照。'); return; }
            const next = JSON.parse(JSON.stringify(liveCountries));
            const target = next.flatMap((country: any) => [...(country.factions || []), ...(country.cities || []).flatMap((city: any) => city.factions || [])]).find((row: any) => row.id === factionId);
            if (!target) return;
            let library: any[] = [];
            try { const raw = await idbStorage.getItem(INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY); const parsed = raw ? JSON.parse(raw) : []; library = Array.isArray(parsed) ? parsed : []; } catch { library = []; }
            if (liveFaction.initialSnapshot) {
                if (!window.confirm(`确定取消锁定「${liveFaction.name}」的初始势力快照？取消后此快照将从初始模板库撤销。`)) return;
                const previousSnapshotId = liveFaction.initialSnapshot.snapshotId;
                delete target.initialSnapshot;
                library = library.filter(row => row?.snapshotId !== previousSnapshotId);
                try {
                    await commitMapEdit('取消初始势力快照锁定', next);
                    await idbStorage.setItem(INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY, JSON.stringify(library));
                    for (const key of [INITIAL_WORLD_TEMPLATE_LIBRARY_KEY, INITIAL_WORLD_SETUP_SETTINGS_KEY]) {
                        try {
                            const raw = await idbStorage.getItem(key);
                            if (!raw) continue;
                            const parsed = JSON.parse(raw);
                            const revoked = revokeInitialFactionSnapshotBinding(parsed, previousSnapshotId);
                            if (JSON.stringify(revoked) !== JSON.stringify(parsed)) await idbStorage.setItem(key, JSON.stringify(revoked));
                        } catch { /* A malformed unrelated template record is left untouched. */ }
                    }
                    refreshSelectedFaction(factionId);
                    setAcademyMessage('已取消初始势力快照锁定；当前势力状态未被回退。');
                } catch (error) { setAcademyMessage(error instanceof Error ? error.message : String(error)); }
                return;
            }
            try {
                const organizationType = target.organizationType || inferFactionOrganizationType(target.name || '');
                const idPrefix = String(target.id || target.name || 'organization').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'organization';
                const worldState = useWorldStore.getState();
                const forceCultivation = worldState.cultivationWorldEnabled ?? Object.keys(worldState.cultivationSystemMap || {}).length > 0;
                target.organizationType = organizationType;
                const splitCatalogs = splitLegacyFactionCatalogs(target as Faction);
                target.learningOffers = splitCatalogs.learningOffers.length ? splitCatalogs.learningOffers
                    : createDefaultFactionLearningOffers({ idPrefix, organizationType, factionName: target.name || '组织', factionDescription: target.description || '' });
                const generatedTechniques = createDefaultFactionTechniqueOffers({ idPrefix, organizationType, factionName: target.name || '组织', factionDescription: target.description || '', factionTier: target.tier || 1, forceCultivation });
                const currentTechniques = splitCatalogs.techniqueOffers;
                const currentTechniqueKeys = new Set(currentTechniques.map((row: any) => `${row.category}:${row.subCategory}`));
                target.techniqueOffers = [...currentTechniques, ...generatedTechniques.filter(row => !currentTechniqueKeys.has(`${row.category}:${row.subCategory}`))];
                const generatedBooks = createDefaultFactionLibraryOffers({ idPrefix, learningOffers: [...target.learningOffers, ...target.techniqueOffers] });
                const currentBooks = Array.isArray(target.libraryOffers) ? target.libraryOffers : [];
                const currentBookKeys = new Set(currentBooks.map((row: any) => row.sourceOfferId || row.abilityId));
                target.libraryOffers = [...currentBooks, ...generatedBooks.filter(row => !currentBookKeys.has(row.sourceOfferId || row.abilityId))];
                target.admissionPolicy = target.admissionPolicy || createDefaultFactionAdmissionPolicy({ organizationType, factionName: target.name || '组织', tier: target.tier || 1, administrativeLevel: target.administrativeLevel || 3 });
                target.jobOpenings = Array.isArray(target.jobOpenings) && target.jobOpenings.length ? target.jobOpenings
                    : createDefaultFactionJobOpenings({ idPrefix, organizationType, factionName: target.name || '组织', factionDescription: target.description || '', factionTier: target.tier || 1 });
                const snapshot = createInitialFactionSnapshot({ faction: target as Faction, worldCountries: next, characters: getAllCharacters(),
                    capturedAtHours: useGameStore.getState().gameTimeInHours, capturedWorldVersion: useGameStore.getState().worldVersion || 0,
                    techniqueLibrary: useWorldStore.getState().techniqueLibrary || [] });
                target.initialSnapshot = snapshot;
                await commitMapEdit('锁定初始势力快照', next);
                await idbStorage.setItem(INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY, JSON.stringify([...library.filter(row => row?.snapshotId !== snapshot.snapshotId), snapshot].slice(-200)));
                refreshSelectedFaction(factionId);
                setAcademyMessage(`已锁定「${liveFaction.name}」的初始势力快照。后续势力发展不会改变这份快照。`);
            } catch (error) { setAcademyMessage(error instanceof Error ? error.message : String(error)); }
        } finally {
            setSnapshotBusy(false);
        }
    };

    const [editMode, setEditMode] = useState(false);
    const [newRegion, setNewRegion] = useState({ name: '', level: '城市', parent: '', desc: '' });
    const [newFaction, setNewFaction] = useState<{ name: string; tier: number; regionKey: string; desc: string; organizationType: FactionOrganizationType; administrativeLevel: number; headquartersFactionId: string; initialCapital: number }>({ name: '', tier: 1, regionKey: '', desc: '', organizationType: 'general', administrativeLevel: 3, headquartersFactionId: '', initialCapital: 100_000 });
    // Derive this only after newFaction's useState has initialized. Reading it
    // above used to trigger a temporal-dead-zone ReferenceError on first render.
    const availableHeadquarters = newFaction.organizationType === 'association'
        ? allFactions.filter(faction => faction.organizationType === 'association'
            && (faction.administrativeLevel || 3) > newFaction.administrativeLevel)
        : [];
    const [joinConfirmVisible, setJoinConfirmVisible] = useState(false);
    const [academyBusy, setAcademyBusy] = useState(false);
    const [academyMessage, setAcademyMessage] = useState('');
    const protagonist = useCharacterStore.getState().getProtagonist();
    const refreshSelectedFaction = (factionId: string) => {
        const location = (useWorldStore.getState().countries || []).flatMap(country => [
            ...(country.factions || []).map(faction => ({ country, city: undefined as Country['cities'][number] | undefined, faction })),
            ...(country.cities || []).flatMap(city => (city.factions || []).map(faction => ({ country, city, faction }))),
        ]).find(row => row.faction.id === factionId);
        if (location) setSelectedFaction({ ...location.faction, countryId: location.country.id, cityId: location.city?.id || '', countryName: location.country.name, cityName: location.city?.name || location.country.name, regionPath: location.city ? `${location.country.name} / ${location.city.name}` : location.country.name });
    };
    const handleFactionApply = async () => {
        if (!selectedFaction || !protagonist?.characterId || academyBusy) return;
        setAcademyBusy(true); setAcademyMessage('正在审核申请…');
        try { const result = await applyToFaction(protagonist.characterId, selectedFaction.id); setAcademyMessage(result.accepted ? `申请通过：${result.reason}` : `申请未通过：${result.reason}`); refreshSelectedFaction(selectedFaction.id); }
        catch (error) { setAcademyMessage(error instanceof Error ? error.message : String(error)); }
        finally { setAcademyBusy(false); }
    };
    const handleFactionStudy = async (offerId: string) => {
        if (!selectedFaction || !protagonist?.characterId || academyBusy) return;
        setAcademyBusy(true); setAcademyMessage('正在研修课程并结算时间…');
        try { const learned = await studyFactionOffer(protagonist.characterId, selectedFaction.id, offerId); setAcademyMessage(`研修完成：${learned.name}（${learned.tier}阶）`); refreshSelectedFaction(selectedFaction.id); }
        catch (error) { setAcademyMessage(error instanceof Error ? error.message : String(error)); }
        finally { setAcademyBusy(false); }
    };
    const handleFactionTechniqueAdd = async (definition: TechniqueDefinitionRecord) => {
        if (!selectedFaction || !protagonist?.characterId || academyBusy) return;
        setAcademyBusy(true); setAcademyMessage('正在将统一功法定义关联到该势力…');
        try {
            const result = await addFactionTechniqueDefinitionToCatalog({
                actorCharacterId: protagonist.characterId, factionId: selectedFaction.id,
                definitionId: definition.definitionId, definitionVersion: definition.definitionVersion,
            });
            setAcademyMessage(result.added ? `已添加统一功法：${definition.name}。` : `该势力已关联统一功法：${definition.name}。`);
            refreshSelectedFaction(selectedFaction.id);
            setFactionTechniquePickerVisible(false);
        } catch (error) {
            setAcademyMessage(error instanceof Error ? error.message : String(error));
        } finally { setAcademyBusy(false); }
    };
    const handleFactionTechniqueRemove = async (offerId: string) => {
        if (!selectedFaction || !protagonist?.characterId || academyBusy) return;
        if (!window.confirm(`确定从「${selectedFaction.name}」的功法传承与典籍目录中移除该条目？已学技能、已购典籍和历史记录会按引用规则保留。`)) return;
        setAcademyBusy(true); setAcademyMessage('正在移除势力目录关联并检查历史引用…');
        try {
            const result = await removeFactionTechniqueFromCatalog({
                actorCharacterId: protagonist.characterId, factionId: selectedFaction.id, offerId,
            });
            const lifecycle = result.definitionLifecycle === 'shared' ? '统一定义仍被其他势力/目录引用，予以保留'
                : result.definitionLifecycle === 'retired' ? '统一定义仍有历史引用，已退役保留'
                    : result.definitionLifecycle === 'deleted' ? '统一定义无任何引用，已安全清理'
                        : '仅移除该势力目录关联';
            setAcademyMessage(`已从势力目录移除。 ${lifecycle}。`);
            refreshSelectedFaction(selectedFaction.id);
        } catch (error) {
            setAcademyMessage(error instanceof Error ? error.message : String(error));
        } finally { setAcademyBusy(false); }
    };
    const handleFactionBookPurchase = async (offerId: string) => {
        if (!selectedFaction || !protagonist?.characterId || academyBusy) return;
        const purchaseId = globalThis.crypto?.randomUUID?.() || `purchase_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        setAcademyBusy(true); setAcademyMessage('正在校验库存、扣款并入库典籍…');
        try {
            const result = await purchaseFactionLibraryBook({ characterId: protagonist.characterId, factionId: selectedFaction.id, offerId, purchaseId });
            setAcademyMessage(`购买成功：${result.itemName}，扣款 ${result.price}，已放入主角背包。`);
            refreshSelectedFaction(selectedFaction.id);
        } catch (error) { setAcademyMessage(error instanceof Error ? error.message : String(error)); }
        finally { setAcademyBusy(false); }
    };
    const handleFactionJobApply = async (opening: NonNullable<Faction['jobOpenings']>[number], skillId: string) => {
        if (!selectedFaction || !protagonist?.characterId || academyBusy || !skillId) return;
        const contractId = globalThis.crypto?.randomUUID?.() || `contract_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        setAcademyBusy(true); setAcademyMessage('正在核对岗位技能、组织等阶和雇主资金…');
        try {
            const contract = await hireCharacterViaLcse({ contractId, characterId: protagonist.characterId, factionId: selectedFaction.id,
                skillId, positionName: opening.title, description: opening.description, annualSalary: opening.annualSalary,
                tier: opening.positionTier, jobOpeningId: opening.id, requiredSkillCategory: opening.requiredSkillCategory,
                requiredSkillSubCategory: opening.requiredSkillSubCategory,
                ...(selectedFaction.positionPolicy?.enabled ? {
                  organizationPositionRoleKind: opening.organizationPositionRoleKind,
                  organizationPositionTier: opening.organizationPositionTier,
                } : {}) });
            setAcademyMessage(`入职成功：${contract.name}，年薪 ${contract.annualSalary}。已生成独立雇佣合同并占用一个招聘名额；不会自动加入组织成员或学员名册，相关身份需分别申请。`);
            refreshSelectedFaction(selectedFaction.id);
        } catch (error) { setAcademyMessage(error instanceof Error ? error.message : String(error)); }
        finally { setAcademyBusy(false); }
    };

    
    const addFaction = async () => {
        const name = newFaction.name.trim();
        if (!name) return;
        const next = JSON.parse(JSON.stringify(countries || []));
        const [countryId, regionId] = newFaction.regionKey.split('::');
        const country = next.find((row: any) => row.id === countryId);
        if (!country || !regionId) { alert('请明确选择势力登记地域（最高地域根节点或某个下级地域），不会再默认落入首个城市。'); return; }
        const isRootRegion = regionId === 'ROOT';
        const city = isRootRegion ? undefined : (country.cities || []).find((row: any) => row.id === regionId);
        if (!isRootRegion && !city) { alert('所选地域已不存在，未创建势力。'); return; }
        const targetFactions = isRootRegion ? (country.factions ||= []) : (city.factions ||= []);
        const factionId = crypto.randomUUID();
        if (!Number.isSafeInteger(newFaction.initialCapital) || newFaction.initialCapital < 0) {
            alert('组织初始注册资金必须为非负安全整数。');
            return;
        }
        const capitalAtHours = useGameStore.getState().gameTimeInHours;
        const initialAssets = newFaction.initialCapital > 0 ? appendEconomyLedger({ currency: newFaction.initialCapital, ledger: [] }, [{
            id: `faction-capital:${factionId}`, kind: 'capital_seed', occurredAtHours: capitalAtHours,
            amount: newFaction.initialCapital, currencyBefore: 0, currencyAfter: newFaction.initialCapital,
            description: '组织创建时设置的初始注册资金', referenceId: factionId, counterpartyFactionId: factionId,
        }]) : { currency: 0, ledger: [] };
        let headquartersFactionId: string | undefined;
        if (newFaction.headquartersFactionId) {
            const headquarters = next.flatMap((region: any) => [
                ...(region.factions || []), ...(region.cities || []).flatMap((candidateCity: any) => candidateCity.factions || []),
            ]).find((candidate: any) => candidate.id === newFaction.headquartersFactionId);
            const hierarchyErrors = validateFactionHierarchy({ id: factionId, organizationType: newFaction.organizationType,
                administrativeLevel: Math.max(1, Math.min(5, Number(newFaction.administrativeLevel) || 1)), headquartersFactionId: newFaction.headquartersFactionId }, headquarters);
            if (hierarchyErrors.length) {
                alert(hierarchyErrors.join('；'));
                return;
            }
            headquartersFactionId = headquarters.id;
        }
        targetFactions.push({
            id: factionId,
            name,
            tier: Math.min(12, Math.max(1, Number(newFaction.tier) || 1)),
            description: newFaction.desc || '',
            leader: '',
            members: [],
            assets: initialAssets,
            diplomacy: [],
            organizationType: newFaction.organizationType,
            administrativeLevel: Math.max(1, Math.min(5, Number(newFaction.administrativeLevel) || 1)),
            ...(headquartersFactionId ? { headquartersFactionId } : {}),
            admissionPolicy: createDefaultFactionAdmissionPolicy({ organizationType: newFaction.organizationType, factionName: name, tier: Number(newFaction.tier) || 1, administrativeLevel: Number(newFaction.administrativeLevel) || 1 }),
            membershipPolicy: createDefaultFactionMembershipPolicy({ organizationType: newFaction.organizationType }),
            learningOffers: createDefaultFactionLearningOffers({ idPrefix: factionId, organizationType: newFaction.organizationType, factionName: name, factionDescription: newFaction.desc }),
            techniqueOffers: createDefaultFactionTechniqueOffers({ idPrefix: factionId, organizationType: newFaction.organizationType, factionName: name, factionDescription: newFaction.desc, factionTier: newFaction.tier, forceCultivation: useWorldStore.getState().cultivationWorldEnabled ?? Object.keys(useWorldStore.getState().cultivationSystemMap || {}).length > 0 }),
            libraryOffers: createDefaultFactionLibraryOffers({ idPrefix: factionId, learningOffers: [...createDefaultFactionLearningOffers({ idPrefix: factionId, organizationType: newFaction.organizationType, factionName: name, factionDescription: newFaction.desc }), ...createDefaultFactionTechniqueOffers({ idPrefix: factionId, organizationType: newFaction.organizationType, factionName: name, factionDescription: newFaction.desc, factionTier: newFaction.tier, forceCultivation: useWorldStore.getState().cultivationWorldEnabled ?? Object.keys(useWorldStore.getState().cultivationSystemMap || {}).length > 0 })] }),
            jobOpenings: createDefaultFactionJobOpenings({ idPrefix: factionId, organizationType: newFaction.organizationType, factionName: name, factionDescription: newFaction.desc, factionTier: Math.min(12, Math.max(1, Number(newFaction.tier) || 1)) }),
            applications: [], enrollments: [], memberCharacterIds: [],
        });
        try {
            await commitMapEdit('创建势力', next);
            setNewFaction({ name: '', tier: 1, regionKey: '', desc: '', organizationType: 'general', administrativeLevel: 3, headquartersFactionId: '', initialCapital: 100_000 });
        } catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '创建势力失败。'); }
    };
    const updateFactionTier = async (countryId: string, cityId: string, factionId: string, tier: number) => {
        const next = JSON.parse(JSON.stringify(countries || []));
        const country = next.find((c: any) => c.id === countryId);
        const city = cityId ? country?.cities?.find((x: any) => x.id === cityId) : undefined;
        const fac = cityId ? city?.factions?.find((f: any) => f.id === factionId) : country?.factions?.find((f: any) => f.id === factionId);
        if (fac) {
            fac.tier = Math.min(12, Math.max(1, tier));
            try { await commitMapEdit('调整势力等阶', next); }
            catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '调整势力等阶失败。'); }
        }
    };
    const removeFaction = async (_countryId: string, _cityId: string, factionId: string) => {
        if (factionManagementBusy) return;
        const target = allWorldFactions(useWorldStore.getState().countries || []).find(faction => faction.id === factionId);
        if (!target) { setFactionManagementMessage('目标势力已不存在。'); return; }
        if (!window.confirm(`确定删除势力「${target.name}」？删除后将移除其组织登记、岗位及附属目录。成员、合同、入学/加入记录、待处理/已接受求职申请、所有权镜像、外交/总部引用或未清算资金会阻止删除。`)) return;
        setFactionManagementBusy(true); setFactionManagementMessage('正在检查组织身份、合同、资金及引用…');
        try {
            await deleteFactionOrganization(factionId);
            if (selectedFaction?.id === factionId) setSelectedFaction(null);
            setFactionManagementMessage(`势力「${target.name}」已删除。`);
        } catch (error) {
            const message = error instanceof Error ? error.message : '删除势力失败。';
            setFactionManagementMessage(message);
            useGameStore.getState()._setError(message);
        } finally { setFactionManagementBusy(false); }
    };

    const moveFaction = async () => {
        if (!selectedFaction || factionManagementBusy || !factionDestination) return;
        const [countryId, cityId] = factionDestination.split('::');
        if (!countryId) { setFactionManagementMessage('请选择有效的目标地域。'); return; }
        setFactionManagementBusy(true); setFactionManagementMessage('正在校验势力身份并迁移登记地点…');
        try {
            await moveFactionOrganization({ factionId: selectedFaction.id, countryId, cityId: cityId || undefined });
            refreshSelectedFaction(selectedFaction.id);
            setFactionDestination('');
            setFactionManagementMessage('势力登记地点迁移完成；FactionId、成员、职位、合同、资金及关系引用均保持不变。此操作不代表领地控制权变化。');
        } catch (error) {
            const message = error instanceof Error ? error.message : '势力迁移失败。';
            setFactionManagementMessage(message);
            useGameStore.getState()._setError(message);
        } finally { setFactionManagementBusy(false); }
    };

    const regionOptions = (rows: readonly Country[]) => rows.flatMap(country => [
        { key: `${country.id}::ROOT`, label: `${country.name} / 最高地域根节点` },
        ...(country.cities || []).map(region => ({ key: `${country.id}::${region.id}`, label: `${country.name} / ${'　'.repeat(Math.max(0, region.depth || 1))}${region.name}` })),
    ]);

    const addRegion = async () => {
        const name = newRegion.name.trim();
        if (!name) return;
        const next = JSON.parse(JSON.stringify(countries || [])) as typeof countries;
        if (!newRegion.parent.trim()) {
            const rootId = crypto.randomUUID();
            next.push({ id: rootId, name, description: `【${newRegion.level}】${newRegion.desc}`, level: newRegion.level, factions: [],
                cities: [{ id: crypto.randomUUID(), name: `${name}中心`, description: newRegion.desc, population: 10000, factions: [], parentRegionId: rootId, level: '中心', depth: 1 }] });
        } else {
            const [countryId, parentKey] = newRegion.parent.split('::');
            const country = next.find(row => row.id === countryId);
            if (!country) { useGameStore.getState()._setError('找不到所选最高地域，未创建地域。'); return; }
            const parentId = parentKey === 'ROOT' ? country.id : parentKey;
            const parent = parentId === country.id ? undefined : (country.cities || []).find(row => row.id === parentId);
            if (parentId !== country.id && !parent) { useGameStore.getState()._setError('找不到所选父地域，未创建地域。'); return; }
            country.cities = country.cities || [];
            country.cities.push({ id: crypto.randomUUID(), name, description: `【${newRegion.level}】${newRegion.desc}`, population: 10000,
                factions: [], parentRegionId: parentId, level: newRegion.level, depth: parent ? (parent.depth || 1) + 1 : 1 });
        }
        try {
            await commitMapEdit('添加地域/城市', next);
            setNewRegion({ name: '', level: '城市', parent: '', desc: '' });
        } catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '添加地域/城市失败。'); }
    };

    const renameRegion = async (regionId: string) => {
        const location = findWorldRegion(countries || [], regionId);
        if (!location) return;
        const currentName = location.isRoot ? location.country.name : location.region!.name;
        const name = window.prompt('输入新的地域名称', currentName)?.trim();
        if (!name || name === currentName) return;
        const next = renameWorldRegion(countries || [], regionId, name);
        const rootRename = location.isRoot;
        const countryId = location.country.id;
        const oldCountryName = location.country.name;
        const oldRegionName = location.region?.name;
        const legacyRegionNameIsUnique = !rootRename
            && (location.country.cities || []).filter(row => row.name === oldRegionName).length === 1;
        const referencedCharacters = getAllCharacters().filter(character => {
            const spatial = character.spatialBinding?.administrativeLocation;
            if (rootRename) return spatial?.countryId === countryId || character.location?.countryName === oldCountryName;
            return spatial?.cityId === regionId || (!spatial?.cityId && legacyRegionNameIsUnique
                && character.location?.countryName === oldCountryName && character.location?.cityName === oldRegionName);
        });
        try {
            await commitMapEdit('编辑地域名称', next);
            for (const character of referencedCharacters) {
                useCharacterStore.getState()._internal_updateCharacter(character.characterId || character.name,
                    { location: rootRename
                        ? { ...character.location, countryName: name }
                        : { ...character.location, cityName: name } },
                    { origin: 'faction-map:rename-region-location', parameters: { regionId, countryId, oldName: currentName, newName: name } });
            }
        } catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '编辑地域失败。'); }
    };

    const reparentRegion = async (regionId: string, targetKey: string) => {
        if (!targetKey) return;
        const [targetCountryId, targetRegionKey] = targetKey.split('::');
        const targetParentRegionId = targetRegionKey === 'ROOT' ? targetCountryId : targetRegionKey;
        const source = findWorldRegion(countries || [], regionId);
        if (!source || source.isRoot) return;
        const targetCountry = (countries || []).find(row => row.id === targetCountryId);
        if (!targetCountry) return;
        const subtreeIds = new Set<string>([regionId]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const row of source.country.cities || []) if (row.parentRegionId && subtreeIds.has(row.parentRegionId) && !subtreeIds.has(row.id)) { subtreeIds.add(row.id); changed = true; }
        }
        if (source.country.id !== targetCountry.id) {
            const occupied = getAllCharacters().some(character => character.location?.countryName === source.country.name
                && (character.spatialBinding?.administrativeLocation?.cityId
                    ? subtreeIds.has(character.spatialBinding.administrativeLocation.cityId)
                    : (source.country.cities || []).some(row => subtreeIds.has(row.id) && row.name === character.location?.cityName)));
            if (occupied) { useGameStore.getState()._setError('该地域子树仍有角色所在地引用，请先迁移角色所在地，再跨最高地域移动。'); return; }
        }
        try {
            const next = moveWorldRegionSubtree(countries || [], { regionId, targetCountryId, targetParentRegionId });
            await commitMapEdit('移动地域及完整下属子树', next);
        } catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '移动地域失败。'); }
    };

    const deleteRegion = async (regionId: string) => {
        const location = findWorldRegion(countries || [], regionId);
        if (!location || location.isRoot || !window.confirm(`确定删除地域「${location.region!.name}」及其全部下属地域？`)) return;
        const subtreeIds = new Set<string>([regionId]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const row of location.country.cities || []) if (row.parentRegionId && subtreeIds.has(row.parentRegionId) && !subtreeIds.has(row.id)) { subtreeIds.add(row.id); changed = true; }
        }
        const characters = getAllCharacters();
        const used = characters.some(character => {
            const spatial = character.spatialBinding?.administrativeLocation;
            if (spatial?.cityId) return subtreeIds.has(spatial.cityId);
            return character.location?.countryName === location.country.name
                && (location.country.cities || []).some(row => subtreeIds.has(row.id) && row.name === character.location?.cityName);
        });
        if (used) { useGameStore.getState()._setError('该地域子树仍有角色所在地引用，请先迁移人物。'); return; }
        try { await commitMapEdit('删除地域及完整下属子树', removeWorldRegionSubtree(countries || [], regionId)); }
        catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '删除地域失败。'); }
    };
    const removeCountry = async (id: string) => {
        const target = (countries || []).find(country => country.id === id);
        if (!target) return;
        if ((target.factions || []).length > 0 || (target.cities || []).some(city => (city.factions || []).length > 0)) {
            useGameStore.getState()._setError('该地域仍有势力登记。请先处理势力及其成员、合同、资金和组织引用，再删除地域。'); return;
        }
        const usedByCharacters = getAllCharacters().some(character => character.spatialBinding?.administrativeLocation?.countryId === target.id
            || character.location?.countryName === target.name);
        if (usedByCharacters) { useGameStore.getState()._setError('仍有角色所在地指向该地域，不能删除。'); return; }
        try { await commitMapEdit('删除地域', (countries || []).filter(country => country.id !== id)); }
        catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : '删除地域失败。'); }
    };

    const handleRemoteInteract = () => {
        if (!remoteTarget || !remotePrompt.trim()) return;
        // 加入剧情互动目标并执行远距离指令
        if (!storyInteractionTargets.includes(remoteTarget)) {
            toggleStoryInteractionTarget(remoteTarget);
        }
        actionHandler.dispatchGameAction({
            mode: 'story',
            source: 'story-map-action',
            prompt: `（远距离剧情互动，对象：${remoteTarget}）${remotePrompt.trim()}`,
            generateText: true,
            hoursToAdvance: 1,
            trackedGoal: null,
        });
        setRemotePrompt('');
        setRemoteTarget(null);
        onClose();
    };

    const selectedFactionRosterLayers = selectedFaction ? deriveFactionRosterLayers(selectedFaction, getAllCharacters()) : { members: [], positions: [], employees: [] };

    return (
        <div className="fixed inset-0 bg-black/70 z-40 flex items-center justify-center animate-fade-in" onClick={event => {
            if (event.target === event.currentTarget) {
                event.stopPropagation();
                onClose();
            }
        }}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700 gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <h2 className="text-2xl font-bold text-indigo-300">地图区域与势力</h2>
                        <button type="button" onClick={() => setProfessionLibraryVisible(true)}
                            className="shrink-0 rounded border border-indigo-700 bg-indigo-950/70 px-3 py-1.5 text-xs text-indigo-200 hover:bg-indigo-900">
                            职业定义库
                        </button>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
                </div>

                <div className="flex-grow flex overflow-hidden">
                    {/* 左：区域树 */}
                    <div className="w-2/5 border-r border-gray-700 overflow-y-auto p-4 space-y-4">
                        {tree.length === 0 && <p className="text-gray-500 text-sm">暂无地图区域数据。请在开局模板中填写「地图区域」与势力。</p>}
                        {tree.map(country => (
                            <div key={country.id} className="space-y-2">
                                <div className="text-indigo-200 font-semibold text-base border-b border-gray-600 pb-1">
                                    {country.name}
                                    <span className="ml-2 text-xs text-gray-500 font-normal">{country.description?.slice(0, 40)}</span>
                                </div>
                                {(country.factions || []).length > 0 && <div className="ml-3 space-y-1"><div className="text-sm text-amber-200">└ {country.name}国家地域中心（根节点本级，不是下属地区）</div>{(country.factions || []).map(f => <button key={f.id} type="button" onClick={() => { setSelectedFaction({ ...f, countryId: country.id, cityId: '', countryName: country.name, cityName: country.name, regionPath: country.name }); setFactionDestination(''); setFactionManagementMessage(''); }} className={`ml-4 w-[calc(100%-1rem)] text-left text-sm px-2 py-1.5 rounded ${selectedFaction?.id === f.id ? 'bg-indigo-600 text-white' : 'bg-gray-700/80 text-gray-200 hover:bg-gray-600'}`}>{f.name} <span className="text-xs text-gray-400">{f.tier}阶</span></button>)}</div>}
                                {(country.cities || []).map(city => (
                                    <div key={city.id} style={{ marginLeft: `${Math.min(8, Math.max(1, city.depth || 1)) * 1.5}rem` }} className="space-y-1">
                                        <div className="text-sm text-cyan-300/90">└ {city.name}</div>
                                        {(city.factions || []).length === 0 && (
                                            <p className="ml-4 text-xs text-gray-600">（无登记势力）</p>
                                        )}
                                        {(city.factions || []).map(f => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => { setSelectedFaction({
                                                    ...f,
                                                    countryId: country.id,
                                                    cityId: city.id,
                                                    countryName: country.name,
                                                    cityName: city.name,
                                                    regionPath: `${country.name} / ${city.name}`,
                                                }); setFactionDestination(''); setFactionManagementMessage(''); }}
                                                className={`ml-4 w-[calc(100%-1rem)] text-left text-sm px-2 py-1.5 rounded ${selectedFaction?.id === f.id ? 'bg-indigo-600 text-white' : 'bg-gray-700/80 text-gray-200 hover:bg-gray-600'}`}
                                            >
                                                {f.name} <span className="text-xs text-gray-400">{f.tier}阶</span>
                                            </button>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        ))}

                        {allFactions.length > 0 && tree.length === 0 && (
                            <ul className="space-y-2">
                                {allFactions.map(f => (
                                    <li key={f.id}>
                                        <button type="button" onClick={() => { setSelectedFaction(f); setFactionDestination(''); setFactionManagementMessage(''); }} className="w-full text-left p-2 rounded bg-gray-700">{f.name}</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* 右：势力详情 */}
                    <div className="w-3/5 overflow-y-auto p-4">
                <div className="p-3 mb-3 border border-gray-700 rounded-lg space-y-2">
                    <div className="flex justify-between items-center">
                        <h3 className="text-sm font-semibold text-indigo-300">地域编辑（地理包含，非权力）</h3>
                        <button type="button" className="text-xs text-amber-300" onClick={() => setEditMode(m => !m)}>{editMode ? '收起' : '展开编辑'}</button>
                    </div>
                    {editMode && (
                        <div className="space-y-2 text-sm">
                            <input className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" placeholder="新建地域名称" value={newRegion.name} onChange={e => setNewRegion(r => ({ ...r, name: e.target.value }))} />
                            <input className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" placeholder="行政级别（国/城/街/星球…）" value={newRegion.level} onChange={e => setNewRegion(r => ({ ...r, level: e.target.value }))} />
                            <select className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newRegion.parent} onChange={e => setNewRegion(r => ({ ...r, parent: e.target.value }))}><option value="">创建新的最高地域（顶层）</option>{regionOptions(countries || []).map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</select>
                            <input className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" placeholder="地域简介" value={newRegion.desc} onChange={e => setNewRegion(r => ({ ...r, desc: e.target.value }))} />
                            <button type="button" className="px-3 py-1 bg-indigo-600 text-white rounded text-xs" onClick={() => void addRegion()}>添加地域</button>
                            <div className="mt-3 p-2 rounded border border-gray-700 space-y-2">
                                <div className="text-indigo-200 font-semibold">新建组织/势力</div>
                                <input className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" placeholder="组织名称" value={newFaction.name} onChange={e => setNewFaction(f => ({ ...f, name: e.target.value }))} />
                                <select className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newFaction.regionKey} onChange={e => setNewFaction(f => ({ ...f, regionKey: e.target.value }))}><option value="">明确选择势力登记地域（必选）</option>{regionOptions(countries || []).map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</select>
                                <select className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newFaction.organizationType} onChange={e => setNewFaction(f => ({ ...f, organizationType: e.target.value as FactionOrganizationType }))}>
                                    <option value="high_school">高中</option><option value="university">大学</option><option value="sect">宗门</option><option value="company">公司</option><option value="association">职业协会</option><option value="government">政府机构</option><option value="research_institute">研究机构</option><option value="general">其他组织</option>
                                </select>
                                <div className="grid grid-cols-2 gap-2">
                                    <label className="text-xs text-gray-400">初始注册资金（世界设定）<input type="number" min="0" step="1" className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newFaction.initialCapital} onChange={e => setNewFaction(f => ({ ...f, initialCapital: Number(e.target.value) }))} /></label>
                                    <label className="text-xs text-gray-400">势力等阶<input type="number" min="1" max="12" className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newFaction.tier} onChange={e => setNewFaction(f => ({ ...f, tier: Number(e.target.value) }))} /></label>
                                    <label className="text-xs text-gray-400">行政级别 1-5<input type="number" min="1" max="5" className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newFaction.administrativeLevel} onChange={e => setNewFaction(f => ({ ...f, administrativeLevel: Number(e.target.value) }))} /></label>
                                </div>
                                {newFaction.organizationType === 'association' && newFaction.administrativeLevel < 5 && <label className="block text-xs text-gray-400">所属上位协会/总势力（可选）
                                    <select className="w-full mt-1 bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" value={newFaction.headquartersFactionId} onChange={e => setNewFaction(f => ({ ...f, headquartersFactionId: e.target.value }))}>
                                        <option value="">独立协会 / 暂无总部</option>
                                        {availableHeadquarters.map(headquarters => <option key={headquarters.id} value={headquarters.id}>{headquarters.name}（行政级别{headquarters.administrativeLevel || 3}）</option>)}
                                    </select>
                                </label>}
                                <input className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-white" placeholder="组织简介" value={newFaction.desc} onChange={e => setNewFaction(f => ({ ...f, desc: e.target.value }))} />
                                <button type="button" className="px-3 py-1 bg-cyan-700 text-white rounded text-xs" onClick={() => void addFaction()}>创建组织并生成课程、典籍目录与招聘岗位</button>
                            </div>
                            <div className="text-xs text-gray-500 space-y-1">
                                {(countries || []).map(c => (
                                    <div key={c.id} className="border-b border-gray-800 py-2 space-y-1">
                                        <div className="flex flex-wrap gap-2 items-center">
                                            <span className="text-gray-200">{c.name}（最高地域根节点）</span>
                                            <button type="button" className="text-indigo-300" onClick={() => void renameRegion(c.id)}>编辑名称</button>
                                            <button type="button" className="text-red-400" onClick={() => void removeCountry(c.id)}>删除顶层</button>
                                        </div>
                                        {(c.cities || []).map(region => (
                                            <div key={region.id} className="flex flex-wrap gap-2 items-center text-gray-400" style={{ marginLeft: `${Math.max(1, region.depth || 1) * 12}px` }}>
                                                · {region.name}（{region.level || '地域'}）
                                                <button type="button" className="text-indigo-300" onClick={() => void renameRegion(region.id)}>编辑</button>
                                                <select className="bg-gray-900 border border-gray-700 text-xs" defaultValue="" onChange={e => { if (e.target.value) void reparentRegion(region.id, e.target.value); e.target.value=''; }}>
                                                    <option value="">移动到分支…</option>
                                                    {regionOptions(countries || []).filter(option => {
                                                        const [optionCountryId, optionRegionId] = option.key.split('::');
                                                        if (optionCountryId !== c.id) return true;
                                                        const forbidden = new Set<string>([region.id]);
                                                        let expanded = true;
                                                        while (expanded) { expanded = false; for (const descendant of c.cities || []) if (descendant.parentRegionId && forbidden.has(descendant.parentRegionId) && !forbidden.has(descendant.id)) { forbidden.add(descendant.id); expanded = true; } }
                                                        return optionRegionId === 'ROOT' || !forbidden.has(optionRegionId);
                                                    }).map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
                                                </select>
                                                <button type="button" className="text-red-400" onClick={() => void deleteRegion(region.id)}>删除及下属地域</button>
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                        {!selectedFaction ? (
                            <div className="space-y-2">
                                <p className="text-gray-500">选择左侧势力查看详情与成员。</p>
                                {factionManagementMessage && <p role="status" className="rounded border border-gray-700 bg-gray-950 p-2 text-xs text-cyan-200 whitespace-pre-wrap">{factionManagementMessage}</p>}
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-xl font-bold text-white">
                                        {selectedFaction.name}
                                        <span className="text-sm font-normal text-gray-400 ml-2">{selectedFaction.tier}阶</span>
                                    </h3>
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" onClick={() => setEditingFaction(selectedFaction)} className="rounded bg-indigo-700 px-3 py-1.5 text-sm text-white hover:bg-indigo-600">编辑势力 / 添加人物</button>
                                        <button type="button" disabled={factionManagementBusy} onClick={() => void removeFaction(selectedFaction.countryId, selectedFaction.cityId, selectedFaction.id)} className="rounded bg-red-800 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-40">删除势力</button>
                                    </div>
                                </div>
                                <p className="text-xs text-indigo-300">登记位置：{selectedFaction.regionPath}</p>
                                <FactionOrganizationOverviewPanel factionId={selectedFaction.id} worldCountries={countries || []} worldCharacters={allCharacters} />
                                {!selectedFaction.cityId && selectedFaction.organizationType === 'government' && (
                                    <TerritorialGovernancePanel
                                        countryId={selectedFaction.countryId}
                                        governmentFactionId={selectedFaction.id}
                                        actorCharacterId={protagonist?.characterId}
                                    />
                                )}
                                <div className="rounded border border-gray-700 bg-gray-900/60 p-3 space-y-2">
                                    <div className="font-semibold text-sm text-cyan-200">势力登记地点迁移</div>
                                    <p className="text-xs text-gray-400">仅迁移组织在世界地图中的登记位置，不改变 FactionId、成员、合同、资金、外交关系，也不改变法理所有权、主权或实际领地控制。</p>
                                    <div className="flex flex-wrap gap-2">
                                        <select className="min-w-0 flex-1 bg-gray-950 border border-gray-700 rounded px-2 py-2 text-sm text-white" value={factionDestination} onChange={event => setFactionDestination(event.target.value)} disabled={factionManagementBusy}>
                                            <option value="">选择目标地域 / 城市</option>
                                            {(countries || []).flatMap(country => [
                                                <option key={`${country.id}::ROOT`} value={`${country.id}::`}>{country.name} / 国家地域中心{country.id === selectedFaction.countryId && !selectedFaction.cityId ? '（当前位置）' : ''}</option>,
                                                ...(country.cities || []).map(city => <option key={`${country.id}::${city.id}`} value={`${country.id}::${city.id}`}>{country.name} / {city.name}{country.id === selectedFaction.countryId && city.id === selectedFaction.cityId ? '（当前位置）' : ''}</option>),
                                            ])}
                                        </select>
                                        <button type="button" disabled={factionManagementBusy || !factionDestination} onClick={() => void moveFaction()} className="rounded bg-cyan-700 px-3 py-2 text-sm text-white disabled:opacity-40">确认迁移</button>
                                    </div>
                                </div>
                                {factionManagementMessage && <p role="status" className="rounded border border-gray-700 bg-gray-950 p-2 text-xs text-cyan-200 whitespace-pre-wrap">{factionManagementMessage}</p>}
                                <div>
                                    <h4 className="text-indigo-300 font-semibold mb-1">简介</h4>
                                    <p className="text-gray-300 whitespace-pre-wrap text-sm">{selectedFaction.description || '暂无'}</p>
                                </div>
                                <div className="p-3 bg-gray-900/70 rounded-lg space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h4 className="text-indigo-300 font-semibold">组织申请、功法传承与职业课程</h4>
                                        <span className="text-xs text-gray-400">{selectedFaction.organizationType || 'general'} · 行政级别 {selectedFaction.administrativeLevel || 3}</span>
                                    </div>
                                    <p className="text-xs text-gray-400">申请后由程序根据年龄、修为、职业能力和组织等级审核。低阶基础课程可免费，高阶课程由组织设置学费与门槛。</p>
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" disabled={academyBusy || !protagonist?.characterId} onClick={() => setFactionTechniquePickerVisible(true)} className="rounded bg-amber-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">从统一功法库添加</button>
                                        <button type="button" disabled={academyBusy || !protagonist?.characterId} onClick={() => setFactionTechniqueLibraryVisible(true)} className="rounded bg-indigo-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">管理统一功法库（编辑/删除）</button>
                                    </div>
                                    <div className="rounded border border-gray-700 bg-gray-950/50 p-2 space-y-1">
                                        <h5 className="text-xs font-semibold text-cyan-200">加入准入条件</h5>
                                        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-300">
                                            {describeFactionAdmissionPolicy(selectedFaction).map((rule, index) => <li key={`${selectedFaction.id}-admission-${index}`}>• {rule}</li>)}
                                        </ul>
                                    </div>
                                    <div className="space-y-3 border-t border-gray-700 pt-3">
                                        <h5 className="font-semibold text-cyan-200">A / B / C 三维准入申请与审批</h5>
                                        <FactionAdmissionPanel factionId={selectedFaction.id} applicantCharacterId={protagonist?.characterId} />
                                        <FactionAdmissionReviewPanel
                                            factionId={selectedFaction.id}
                                            reviewerCharacterId={protagonist?.characterId}
                                        />
                                    </div>
                                    {(() => {
                                        const projectedMember = protagonist?.characterId
                                            ? selectedFactionRosterLayers.members.find(row => row.characterId === protagonist.characterId)
                                            : undefined;
                                        // Legacy saves historically used course Enrollment as their membership
                                        // projection. Only keep that fallback when the optional B-layer policy
                                        // field is absent; explicit V416 programs use membershipRecords instead.
                                        const isLegacyFaction = selectedFaction.membershipPolicy === undefined;
                                        const isCourseEnrolled = isLegacyFaction && !!protagonist?.characterId
                                            && (selectedFaction.enrollments || []).some(row => row.characterId === protagonist.characterId);
                                        const isMember = !!protagonist?.characterId && (!!projectedMember || isCourseEnrolled);
                                        const isMembershipSuspended = !!projectedMember
                                            && projectedMember.roleTitles.some(title => title.endsWith('（暂停）'));
                                        const membershipProgramDisabled = selectedFaction.membershipPolicy?.enabled === false;
                                        return <>
                                            {isLegacyFaction
                                                ? <button type="button" disabled={academyBusy || !protagonist?.characterId || isMember || membershipProgramDisabled} className="px-3 py-1.5 rounded bg-indigo-600 text-white text-sm disabled:opacity-50" onClick={() => setJoinConfirmVisible(true)}>{isMembershipSuspended ? '成员资格已暂停' : isMember ? '已加入该组织' : membershipProgramDisabled ? '该组织不设正式成员制度' : '申请正式成员'}</button>
                                                : <span className="text-xs text-gray-500">{isMember ? '已加入正式成员计划' : membershipProgramDisabled ? '该组织不设正式成员制度' : '请在上方 A / B / C 面板明确选择 B 层成员申请。'}</span>}
                                            {membershipProgramDisabled && <p className="text-xs text-gray-500">该组织仅开放运营岗位，不设立正式聚集成员/会员体系；可继续申请下方公开招聘岗位。</p>}
                                            {(selectedFaction.techniqueOffers || []).map(offer => (
                                                <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/50 pt-2">
                                                    <div className="min-w-0"><div className="text-sm text-amber-100">修行功法：{offer.name} · {offer.tier}阶 / 品质{offer.qualityTier}</div><div className="text-xs text-gray-400">{offer.category} / {offer.subCategory} · 研修 {offer.tier}天 · 统一定义 {offer.definitionId || '待同步'}@{offer.definitionVersion || '—'} · {offer.description}</div></div>
                                                    <div className="flex flex-wrap gap-2">
                                                        <button type="button" disabled={academyBusy || !protagonist?.characterId || !isMember} className="px-2 py-1 rounded bg-amber-800 text-white text-xs disabled:opacity-50" onClick={() => handleFactionStudy(offer.id)}>修习功法</button>
                                                        <button type="button" disabled={academyBusy || !protagonist?.characterId} className="px-2 py-1 rounded bg-red-900 text-white text-xs disabled:opacity-50" onClick={() => void handleFactionTechniqueRemove(offer.id)}>从势力目录移除</button>
                                                    </div>
                                                </div>
                                            ))}
                                            {(selectedFaction.learningOffers || []).map(offer => (
                                                <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-700 pt-2">
                                                    <div className="min-w-0"><div className="text-sm text-gray-100">{offer.name} · {offer.tier}阶 / 品质{offer.qualityTier}</div><div className="text-xs text-gray-400">{offer.category} / {offer.subCategory} · 学费 {offer.tuition} · 研修 {offer.tier}天</div></div>
                                                    <button type="button" disabled={academyBusy || !protagonist?.characterId || !isMember} className="px-2 py-1 rounded bg-emerald-700 text-white text-xs disabled:opacity-50" onClick={() => handleFactionStudy(offer.id)}>学习</button>
                                                </div>
                                            ))}
                                            {!isMember && (selectedFaction.learningOffers || []).length > 0 && <p className="text-xs text-gray-500">加入组织后方可学习内部课程。</p>}
                                            <div className="border-t border-gray-700 pt-3 mt-3 space-y-2">
                                                <h5 className="text-amber-300 text-sm font-semibold">功法阁 / 专业典籍商店</h5>
                                                <p className="text-xs text-gray-400">购买的是实体书籍副本，进入背包后仍需满足悟性、修为、资质与前置能力条件才能研修；购买不会直接授予能力。</p>
                                                {(selectedFaction.libraryOffers || []).map(offer => (
                                                    <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-800 pt-2">
                                                        <div className="min-w-0"><div className="text-sm text-gray-100">{offer.name} · {offer.tier}阶 / 品质{offer.qualityTier}</div><div className="text-xs text-gray-400">{offer.category} / {offer.subCategory} · 售价 {offer.price} · {offer.stockRemaining === null ? '库存不限' : `库存 ${offer.stockRemaining}`}</div></div>
                                                        <button type="button" disabled={academyBusy || !protagonist?.characterId || (offer.requiresMembership !== false && !isMember) || offer.stockRemaining === 0} className="px-2 py-1 rounded bg-amber-700 text-white text-xs disabled:opacity-50" onClick={() => handleFactionBookPurchase(offer.id)}>购买典籍</button>
                                                    </div>
                                                ))}
                                                {!isMember && (selectedFaction.libraryOffers || []).length > 0 && <p className="text-xs text-gray-500">内部典籍需先加入该组织。</p>}
                                                {!(selectedFaction.libraryOffers || []).length && <p className="text-xs text-gray-500">该组织尚无公开典籍目录。</p>}
                                            </div>
                                            <div className="border-t border-gray-700 pt-3 mt-3 space-y-2">
                                                <h5 className="text-cyan-300 text-sm font-semibold">公开招聘 / 职业岗位</h5>
                                                <p className="text-xs text-gray-400">岗位根据技能类别、专业方向、技能等阶、修为和组织资金验证。入职只建立独立雇佣合同并占用招聘名额；组织成员身份和学员 Enrollment 不会自动改变。</p>
                                                {(selectedFaction.jobOpenings || []).map(opening => {
                                                    const matches = (protagonist?.skills || []).filter((skill: any) => skill.category === opening.requiredSkillCategory
                                                        && skill.subCategory === opening.requiredSkillSubCategory && Number.isInteger(skill.tier)
                                                        && skill.tier >= Math.max(opening.minimumSkillTier, opening.positionTier)
                                                        && (skill.category !== 'cultivation_profession' || (protagonist?.combatStats?.cultivationLevel?.tier || 0) >= opening.positionTier));
                                                    const selectedSkillId = jobSkillSelections[opening.id] || matches[0]?.id || '';
                                                    const employerFunds = Number(selectedFaction.assets?.currency || 0);
                                                    const canAffordOneMonth = Number.isSafeInteger(employerFunds) && employerFunds >= Math.floor(opening.annualSalary / 12);
                                                    return <div key={opening.id} className="border-t border-gray-800 pt-2 space-y-1">
                                                        <div className="flex flex-wrap justify-between gap-2"><span className="text-sm text-gray-100">{opening.title} · 技能等阶 {opening.positionTier}/12{selectedFaction.positionPolicy?.enabled ? ` · C 层第 ${opening.organizationPositionTier ?? "未配置"} 阶` : ""}</span><span className="text-xs text-gray-400">名额 {opening.openingsRemaining} · 年薪 {opening.annualSalary}</span></div>
                                                        <p className="text-xs text-gray-400">部门：{opening.department || '未分类'} · 业务：{opening.businessDomain || opening.description} </p><p className="text-xs text-gray-400">要求：{opening.requiredSkillCategory} / {opening.requiredSkillSubCategory} · 技能至少 {Math.max(opening.minimumSkillTier, opening.positionTier)} 阶</p>
                                                        {opening.active && opening.openingsRemaining > 0 ? <div className="flex flex-wrap gap-2">
                                                            <select className="min-w-0 flex-1 bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-white" value={selectedSkillId} onChange={event => setJobSkillSelections(previous => ({ ...previous, [opening.id]: event.target.value }))}>
                                                                <option value="">选择符合要求的已掌握技能</option>
                                                                {matches.map((skill: any) => <option key={skill.id} value={skill.id}>{skill.name} · {skill.tier}阶</option>)}
                                                            </select>
                                                            {selectedFaction.membershipPolicy === undefined && !selectedFaction.positionPolicy?.enabled
                                                                ? <button type="button" disabled={academyBusy || !selectedSkillId || !protagonist?.characterId || !canAffordOneMonth} className="px-2 py-1 rounded bg-cyan-700 text-white text-xs disabled:opacity-50" onClick={() => handleFactionJobApply(opening, selectedSkillId)}>旧版岗位直聘</button>
                                                                : <span className="self-center text-[11px] text-gray-500">请在上方 A / B / C 面板提交该岗位的正式应聘申请。</span>}
                                                        </div> : <p className="text-xs text-gray-500">该岗位已关闭或名额已满。</p>}
                                                        {!matches.length && <p className="text-xs text-gray-500">尚未掌握符合该岗位的技能，可先研修相应书籍或课程。</p>}
                                                        {!canAffordOneMonth && <p className="text-xs text-amber-400">组织可用资金不足以承担首月工资，暂不可聘用。</p>}
                                                    </div>;
                                                })}
                                                {!(selectedFaction.jobOpenings || []).length && <p className="text-xs text-gray-500">该组织暂未发布招聘岗位。</p>}
                                            </div>
                                        </>;
                                    })()}
                                    
                                    {!(selectedFaction.learningOffers || []).length && <p className="text-xs text-gray-500">该组织尚未公开课程。</p>}
                                    {academyMessage && <p className="text-xs text-cyan-200 whitespace-pre-wrap">{academyMessage}</p>}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                    {[
                                      { label: '所有者', id: selectedFaction.ownerCharacterId, fallback: (selectedFaction as any).owner },
                                      { label: '掌控人（所有者兼最高管理者）', id: selectedFaction.controllerCharacterId || selectedFaction.leaderCharacterId, fallback: (selectedFaction as any).controller || selectedFaction.leader },
                                    ].map(role => {
                                      const character = role.id ? getAllCharacters().find(row => row.characterId === role.id) : null;
                                      return <div key={role.label} className="rounded bg-gray-900/70 p-2">
                                        <div className="text-xs text-indigo-300">{role.label}</div>
                                        <div className="text-sm text-gray-200">{character?.name || (role as any).fallback || (role.id ? `未解析 ID：${role.id}` : '未指定')}</div>
                                      </div>;
                                    })}
                                </div>
                                <div className="space-y-4">
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                            <h4 className="text-indigo-300 font-semibold">正式成员与学员（B 层）</h4>
                                            <span className="text-xs text-gray-500">独立成员/Enrollment 事实</span>
                                        </div>
                                        {selectedFactionRosterLayers.members.length === 0 ? (
                                            <p className="text-gray-500 text-sm">暂无正式成员记录；只有雇佣合同不会自动成为成员。</p>
                                        ) : (
                                            <ul className="space-y-2">
                                                {selectedFactionRosterLayers.members.map((row, index) => (
                                                    <li key={row.characterId || `legacy-${row.characterName}-${index}`} className="flex flex-wrap items-center gap-2 p-2 bg-gray-900/60 rounded">
                                                        {row.character ? <button type="button" className="text-pink-300 hover:underline text-sm font-medium" onClick={() => setPanelChar(row.character!.characterId || row.character!.name)}>{row.character.name}</button>
                                                          : <span className="text-amber-300 text-sm">{row.characterName}（未解析旧身份）</span>}
                                                        {row.character && <span className="text-xs text-gray-500">{row.character.gender} · {row.character.combatStats?.cultivationLevel?.name || '未设修为'}</span>}
                                                        <div className="flex flex-wrap gap-1">{row.roleTitles.map((title, roleIndex) => <span key={`${title}-${roleIndex}`} className="text-[11px] rounded bg-indigo-900/70 px-2 py-1 text-indigo-200">{title}</span>)}</div>
                                                        {row.membershipRecord && <div className="w-full rounded border border-indigo-900/60 bg-gray-950/60 p-2 space-y-1">
                                                            <div className="text-[11px] text-indigo-200">
                                                                B 层等级 {row.membershipRecord.currentTier}/5 · 历史最高 {row.membershipRecord.highestTierAttained}/5
                                                                · 累计消费 {row.membershipRecord.lifetimeSpend.toLocaleString()} · 贡献积分 {row.membershipRecord.contributionPoints.toLocaleString()}
                                                                · 服务 {row.membershipRecord.serviceHours.toLocaleString()} 小时 · 出勤 {row.membershipRecord.attendanceCount.toLocaleString()} 次
                                                            </div>
                                                            <div className="text-[10px] text-gray-400">
                                                                {row.membershipRecord.contributionReceipts.length === 0 ? '暂无可追溯贡献凭证' : `贡献凭证 ${row.membershipRecord.contributionReceipts.length} 条：`}
                                                            </div>
                                                            {row.membershipRecord.contributionReceipts.slice(-3).reverse().map(receipt => <div key={receipt.receiptId} className="text-[10px] text-gray-500">
                                                                {receipt.description} · {receipt.kind} · 消费 {receipt.currencyAmount.toLocaleString()} · 贡献 {receipt.contributionPoints.toLocaleString()} · 服务 {receipt.serviceHours.toLocaleString()} 小时 · 世界时间 {receipt.occurredAtHours.toLocaleString()}
                                                            </div>)}
                                                        </div>}
                                                        {row.unresolvedLegacy && <span className="text-[10px] text-amber-400">旧版姓名记录无法唯一对应角色，请手动校正</span>}
                                                        {row.character && <button type="button" className="text-xs px-2 py-1 rounded bg-indigo-700 text-white hover:bg-indigo-600" onClick={() => setRemoteTarget(row.character!.name)}>剧情互动</button>}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                    <FactionMemberCohortPanel
                                        faction={selectedFaction}
                                        actorCharacterId={protagonist?.characterId}
                                        onUpdated={() => refreshSelectedFaction(selectedFaction.id)}
                                    />
                                    <FactionUnitCohortPanel faction={selectedFaction} />
                                    <div className="border-t border-gray-700 pt-3">
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                            <h4 className="text-emerald-300 font-semibold">独立雇佣合同人员（C 层）</h4>
                                            <span className="text-xs text-gray-500">按 employerFactionId 读取</span>
                                        </div>
                                        {selectedFactionRosterLayers.employees.length === 0 ? <p className="text-gray-500 text-sm">暂无稳定势力 ID 绑定的雇佣合同。</p> : (
                                            <ul className="space-y-2">
                                                {selectedFactionRosterLayers.employees.map(row => (
                                                    <li key={row.characterId} className="flex flex-wrap items-center gap-2 p-2 bg-gray-900/60 rounded">
                                                        <button type="button" className="text-pink-300 hover:underline text-sm font-medium" onClick={() => setPanelChar(row.character.characterId || row.character.name)}>{row.characterName}</button>
                                                        <div className="flex flex-wrap gap-1">{row.professionContracts.map(contract => <span key={contract.id} className={`text-[11px] rounded px-2 py-1 ${contract.contractStatus === 'terminated' ? 'bg-gray-800 text-gray-400' : 'bg-emerald-900/70 text-emerald-200'}`}>{contract.name} · {contract.contractStatus === 'terminated' ? '已离职' : '在职'}</span>)}</div>
                                                        {row.character && <button type="button" className="text-xs px-2 py-1 rounded bg-indigo-700 text-white hover:bg-indigo-600" onClick={() => setRemoteTarget(row.character.name)}>剧情互动</button>}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                    {selectedFactionRosterLayers.positions.length > 0 && <div className="border-t border-gray-700 pt-3">
                                        <h4 className="text-amber-300 font-semibold mb-2">组织任命 / 管理职务</h4>
                                        <ul className="space-y-2">{selectedFactionRosterLayers.positions.map((row, index) => <li key={row.characterId || `legacy-position-${row.characterName}-${index}`} className="flex flex-wrap items-center gap-2 p-2 bg-gray-900/60 rounded">
                                            {row.character ? <button type="button" className="text-pink-300 hover:underline text-sm font-medium" onClick={() => setPanelChar(row.character!.characterId || row.character!.name)}>{row.characterName}</button> : <span className="text-amber-300 text-sm">{row.characterName}（未解析）</span>}
                                            <div className="flex flex-wrap gap-1">{row.roleTitles.map((title, roleIndex) => <span key={`${title}-${roleIndex}`} className="text-[11px] rounded bg-amber-900/70 px-2 py-1 text-amber-200">{title}</span>)}</div>
                                            {row.organizationPositionAssignments?.map((assignment, gradeIndex) => <span key={`${assignment.roleKind}-${assignment.title}-${gradeIndex}`} className="rounded bg-cyan-900/60 px-2 py-1 text-[10px] text-cyan-200">
                                                {assignment.title} · C 层第 {assignment.tier} 阶（历史最高 {assignment.highestTierAttained} 阶）
                                            </span>)}
                                            {row.unresolvedLegacy && <span className="text-[10px] text-amber-400">旧版职务姓名无法唯一对应角色</span>}
                                        </li>)}</ul>
                                    </div>}
                                </div>

                                <div className="border-t border-gray-700 pt-3 flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h4 className="text-indigo-300 font-semibold">初始势力生成绑定</h4>
                                        <p className="text-xs text-gray-500">锁定时捕获当前势力结构、功法课程、资产、成员身份与成员 Character 状态；独立背包和关系 SSOT 不在本快照内，后续势力变化不会改写已捕获数据。</p>
                                    </div>
                                    <button type="button" disabled={snapshotBusy} onClick={() => void updateInitialFactionSnapshot(selectedFaction.id)} className={`rounded px-3 py-2 text-sm font-semibold ${selectedFaction.initialSnapshot ? 'bg-red-700 text-white hover:bg-red-600' : 'bg-white text-gray-900 hover:bg-gray-200'}`}>
                                        {snapshotBusy ? '处理中…' : selectedFaction.initialSnapshot ? '已锁定 · 点击取消' : '锁定初始势力生成'}
                                    </button>
                                    {selectedFaction.initialSnapshot && <span className="w-full text-[11px] text-red-300">快照时间：游戏第 {selectedFaction.initialSnapshot.capturedAtHours} 小时 · 成员 {selectedFaction.initialSnapshot.memberCharacterSnapshots.length} 人 · 快照 ID：{selectedFaction.initialSnapshot.snapshotId}</span>}
                                </div>
                                {remoteTarget && (
                                    <div className="p-3 border border-indigo-700 rounded-lg space-y-2">
                                        <p className="text-sm text-indigo-200">远距离剧情互动 → {remoteTarget}</p>
                                        <input
                                            className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-2 text-sm text-white"
                                            placeholder="例如：去和她见面 / 打电话给她"
                                            value={remotePrompt}
                                            onChange={e => setRemotePrompt(e.target.value)}
                                        />
                                        <div className="flex gap-2">
                                            <button type="button" className="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded" onClick={handleRemoteInteract}>发送</button>
                                            <button type="button" className="px-3 py-1.5 bg-gray-600 text-white text-sm rounded" onClick={() => setRemoteTarget(null)}>取消</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>


            {joinConfirmVisible && selectedFaction && protagonist && (() => {
                const admissionPreview = resolveFactionAdmission(protagonist, selectedFaction);
                return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="申请加入势力确认"><div className="w-full max-w-lg space-y-3 rounded-xl border border-indigo-600 bg-gray-900 p-5 shadow-2xl"><h3 className="text-lg font-semibold text-indigo-200">确认申请加入「{selectedFaction.name}」</h3><p className="text-sm text-gray-300">将以当前主角状态提交加入申请。程序会在正式提交时重新核验准入条件和资金，以下预览不是最终承诺。</p><div className="rounded bg-gray-950 p-3 text-sm space-y-1"><p className={admissionPreview.ok ? 'text-emerald-300' : 'text-amber-300'}>{admissionPreview.ok ? '当前预检：符合准入条件' : '当前预检：未达到准入条件'}</p><p className="text-gray-300">{admissionPreview.reason}</p><p className="text-gray-300">申请费用：{admissionPreview.applicationFee}</p></div><p className="text-xs text-amber-300">申请仍会遵循当前势力的既有准入与审核规则；确认后才会执行申请事务。</p><div className="flex justify-end gap-2"><button type="button" disabled={academyBusy} onClick={() => setJoinConfirmVisible(false)} className="rounded bg-gray-700 px-3 py-2 text-sm">取消</button><button type="button" disabled={academyBusy || !protagonist.characterId} onClick={async () => { setJoinConfirmVisible(false); await handleFactionApply(); }} className="rounded bg-indigo-700 px-3 py-2 text-sm text-white disabled:opacity-40">确认并提交申请</button></div></div></div>;
            })()}
            {panelChar && (
                <CharacterScreen
                    onClose={() => setPanelChar(null)}
                    initialSelectedCharacterId={panelChar && getAllCharacters().some(character => character.characterId === panelChar) ? panelChar : null}
                    initialSelectedName={panelChar && !getAllCharacters().some(character => character.characterId === panelChar) ? panelChar : null}
                />
            )}
            {editingFaction && (
                <FactionOrganizationEditor
                    faction={editingFaction}
                    onClose={() => setEditingFaction(null)}
                    onSaved={() => refreshSelectedFaction(editingFaction.id)}
                />
            )}
            {professionLibraryVisible && (
                <ProfessionDefinitionLibraryPanel onClose={() => setProfessionLibraryVisible(false)} />
            )}
            {factionTechniquePickerVisible && (
                <TechniqueLibraryPanel
                    onClose={() => setFactionTechniquePickerVisible(false)}
                    selectionMode
                    selectionCategories={['technique', 'spirit_technique', 'secret_art']}
                    onSelectDefinition={definition => { void handleFactionTechniqueAdd(definition); }}
                />
            )}
            {factionTechniqueLibraryVisible && (
                <TechniqueLibraryPanel onClose={() => {
                    setFactionTechniqueLibraryVisible(false);
                    if (selectedFaction) refreshSelectedFaction(selectedFaction.id);
                }} />
            )}
        </div>
    );
};

export default FactionScreen;
