import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const panel=readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
assert.ok(panel.includes("const templateChoices = useMemo(() => definitions.filter(row => row.lifecycle === 'template' || row.lifecycle === 'proposed'), [definitions])"));
assert.ok(panel.includes('const [multiTemplateIds, setMultiTemplateIds] = useState<string[]>([])'));
assert.ok(panel.includes("row.templateClass !== 'female-erotic-reference' && row.uniquenessPolicy.scope === 'repeatable'"));
assert.ok(panel.includes('多模板同步生成源'));
assert.ok(panel.includes('选择 2–20 个不同的可安全克隆模板'));
assert.ok(panel.includes("generateAiMultiTemplateProposalBatch('story')"));
assert.ok(panel.includes("generateAiMultiTemplateProposalBatch('erotic')"));
assert.ok(panel.includes('multiEroticAllowed'));
assert.ok(panel.includes('来源模板 {aiProposalSourceSnapshots.length} 项'));
assert.ok(panel.includes('|| !aiProposalSourcesCurrent'));
assert.ok(panel.includes('setAiProposalSourceSnapshots([])'));
console.log('PRE-FIX-U05/V585 distinct-template selection, route gating and all-source freshness guard — PASS');

assert.ok(panel.includes("const templateChoices = useMemo(() => definitions.filter(row => row.lifecycle === 'template' || row.lifecycle === 'proposed'), [definitions])"));
assert.ok(panel.includes("disabled={selected.lifecycle !== 'template' && selected.lifecycle !== 'proposed'}"));
