/**
 * Architecture inventory for cross-domain expansion. A domain listed here is
 * not implemented merely because the kernel can support it; only registered
 * adapters can execute. This keeps future scope explicit without fake features.
 */
export interface LcseDomainCapability {
  domainId: string;
  structureTypes: readonly string[];
  operationFamilies: readonly string[];
  adapterStatus: 'PARTIALLY_IMPLEMENTED' | 'ADAPTER_NOT_REGISTERED';
  note: string;
}

export const LCSE_DOMAIN_CAPABILITY_CATALOG: readonly LcseDomainCapability[] = Object.freeze([
  { domainId: 'profession', structureTypes: ['character', 'faction', 'organization', 'job-opening', 'ability'], operationFamilies: ['hire', 'terminate', 'service-delivery'], adapterStatus: 'PARTIALLY_IMPLEMENTED', note: 'V20.65 首个真实垂直切片；仅 profession.hire 接入通用内核，不能视为整个 profession 领域已完成。' },
  { domainId: 'character', structureTypes: ['character', 'identity-contract', 'life-state'], operationFamilies: ['create', 'rename', 'life-cycle', 'attribute-change'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '复用统一身份/版本/生命周期接口；不得绕过 Character 权威服务。' },
  { domainId: 'inventory', structureTypes: ['item', 'inventory', 'ownership'], operationFamilies: ['create', 'transfer', 'equip', 'consume', 'craft-input'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '必须遵守唯一所有权、交易原子性与物品归属规则。' },
  { domainId: 'ability', structureTypes: ['ability', 'skill', 'learning-source'], operationFamilies: ['learn', 'train', 'teach', 'forget', 'activate'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '复用现有技能资格与学习来源规则，不在此定义第二套技能规则。' },
  { domainId: 'commerce', structureTypes: ['market', 'listing', 'offer', 'item', 'currency-account'], operationFamilies: ['buy', 'sell', 'quote', 'settle'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '未来功法/商品买卖使用同一 Goal/Event/Transition/SIR 生命周期。' },
  { domainId: 'economy', structureTypes: ['currency-account', 'ledger', 'salary-schedule', 'resource-pool'], operationFamilies: ['transfer', 'settle', 'income', 'budget-commitment'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '资金余额与账本必须来自权威领域服务；成本核算与扣款严格区分。' },
  { domainId: 'production', structureTypes: ['recipe', 'facility', 'work-order', 'material-lot', 'product-lot'], operationFamilies: ['manufacture', 'refine', 'assemble', 'quality-check'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '支持多阶段生产、物料消耗、产出批次和跨周期等待；未实现。' },
  { domainId: 'territory-map', structureTypes: ['map-node', 'location', 'territory', 'route', 'settlement'], operationFamilies: ['travel', 'claim', 'transfer-control', 'topology-change'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '地图投影不是权威事实；拓扑/控制权变化属于高风险结构变换。' },
  { domainId: 'npc-autonomy', structureTypes: ['character', 'goal', 'event-task', 'schedule', 'memory'], operationFamilies: ['sense', 'plan', 'apply', 'work', 'social-action', 'replan'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: 'NPC currentIntent 是意图来源，不是执行结果；未来通过同一内核提交命令。' },
  { domainId: 'combat', structureTypes: ['character', 'combat-session', 'combat-round', 'ability'], operationFamilies: ['resolve-round', 'apply-effect', 'finish-combat'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '现有战斗规则保持唯一权威；只有明确风险场景升级完整 LCSE。' },
  { domainId: 'organization', structureTypes: ['faction', 'organization', 'member', 'enrollment', 'job-opening'], operationFamilies: ['admit', 'hire', 'promote', 'restructure', 'dissolve'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '组织身份、成员关系、职位和治理权限由组织领域适配器提供。' },
  { domainId: 'social-relationship', structureTypes: ['character', 'relationship-edge', 'relationship-contract'], operationFamilies: ['form', 'change', 'sever', 'reconcile'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '保留现有关系权威服务、基数规则与生命周期；投影和叙事不作为权威事实。' },
  { domainId: 'world-simulation', structureTypes: ['world-event', 'world-clock', 'region', 'environment'], operationFamilies: ['advance-time', 'resolve-event', 'change-environment'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '世界调度与时间推进只通过领域服务接入，不能直接替换现有 worldScheduler。' },
  { domainId: 'resource-management', structureTypes: ['resource-pool', 'resource-node', 'inventory-lot'], operationFamilies: ['gather', 'allocate', 'consume', 'regenerate'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '资源占用、消耗与恢复需要明确所有权、预算和提交后回读。' },
  { domainId: 'crafting', structureTypes: ['recipe', 'work-order', 'material-lot', 'product-lot'], operationFamilies: ['craft', 'refine', 'assemble', 'upgrade'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '未来工艺、功法制作和工业流程使用相同多步骤事态与 Saga 接口。' },
  { domainId: 'transport', structureTypes: ['character', 'vehicle', 'location', 'route'], operationFamilies: ['move', 'travel', 'dispatch', 'arrive'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '地图路径、空间约束与位置更新由地图/移动适配器维护。' },
  { domainId: 'quest-narrative', structureTypes: ['quest', 'journal-goal', 'world-event', 'story-fact'], operationFamilies: ['propose', 'track', 'confirm', 'resolve'], adapterStatus: 'ADAPTER_NOT_REGISTERED', note: '叙事投影与世界事实区分，现有 Journal Goal / WorldEvent 不被本轮替换。' },
]);

export function getLcseDomainCapability(domainId: string): LcseDomainCapability | undefined {
  return LCSE_DOMAIN_CAPABILITY_CATALOG.find(row => row.domainId === domainId);
}
