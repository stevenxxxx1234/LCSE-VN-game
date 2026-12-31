# PRE-FIX-U07 / V567 — Total-faction and subordinate-organization terminology

- Normalized the organization editor/overview to 总势力、上级总势力/组织、下属公司/机构/势力.
- Removed user-facing 父组织/子级/分公司/子公司 terminology from the editor and overview. Legacy internal parentFactionId/nodeKind identifiers remain unchanged for save compatibility.
- Branch and subsidiary records share the same user-facing subordinate organization label; their existing internal nodeKind values remain intact so no persisted organization data is rewritten.
- Kept hierarchy, explicit operational/governance control, and equity holdings as three independent relations. No control is inferred from hierarchy or ownership.
- Updated legacy association headquarters label to 上级协会/总势力.
- Updated V431/V547 assertions and added V567 terminology regression to the aggregate suite. Broader full-screen string audit remains pending.