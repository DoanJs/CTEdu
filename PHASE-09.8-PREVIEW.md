# Phase 09.8 – Teacher Entries preview
Base: CTEdu.zip supplied in this turn. Overlay relative to project root. Backup Git and Firestore first. Do not deploy to production yet.

Implemented: legacy attendance UI export, independent teacher documents, per-entry revision, transactional day/teaching projection, service version lookup by attendance date, simple membership, legacy allocation import on first write, teacher query/index/rules. Existing service registration UI and history retained. No automatic deletion or migration of existing data.

Limitations: substitute engine is NOT integrated; guards prevent it from overwriting new-schema days and prevent ordinary attendance on legacy locked days. Old attendance is not shown in teacher-specific calendar until imported; old absence without teacher attribution is not migrated. No historical membership reconstruction, financial reconciliation, current-version scheduler, or finance-field privacy redesign. Existing latestService includes fees in readable child document. No full build, rules emulator or live test. Do not use this preview for real attendance. Existing V2 deployed functions must not be used with this schema. Old clients are incompatible. Do not delete historical collections.

Local checks: npm ci; npm run build. Before any test deployment, use a separate Firebase test project and verify rules, indexes, concurrent saves, admin target selection, legacy data, substitute behavior and old client rejection. Production rollout requires completing the above limitations.
