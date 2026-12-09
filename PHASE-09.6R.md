# Phase 09.6R — Restore Phase 09.1 attendance

Base: user's CTEdu.zip. Attendance.tsx restored byte-for-byte from Phase 09; CSS already matches Phase 09.1; Substitutes.tsx already matches Phase 09. Backend attendance.ts and substitutes.ts already match HHEdu byte-for-byte and are unchanged. Children/assignment and other modules are unchanged. Removed MonthlyAttendance.tsx, monthly-attendance.css, obsolete refresh-signal rule and rule insertion script. V2 endpoints remain as existing retired stubs so older clients cannot write V2 after deployment. No Firebase data deletion or migration.

Use this full source archive in a NEW folder (not overlay). Generated dist/lib and node_modules omitted; existing .env.local and .firebaserc retained. Install dependencies with npm ci; if lockfile conflict occurs, inspect npm output before updating dependencies. Run npm run build. Deploy legacy functions and retired V2 endpoints plus rules:

```
firebase deploy --only firestore:rules,functions:saveAttendance,functions:getAttendanceTeachers,functions:getAttendanceHistoryNames,functions:mutateSubstitute,functions:getAttendanceMonthV2,functions:saveAttendanceV2,functions:listAttendanceChildrenV2 --project ctedu-3d5fe
```

Deploy frontend via existing hosting pipeline after build. Test admin/teacher/parent, past dates, revoke access, substitute and teaching summary. Legacy shared child-day record, not independent teacher records; V2-only records not migrated or displayed. Existing substitute locks remain. Back up Firebase and reconcile V2-only records before production. No live Firebase tests or full build performed; offline npm ci failed (ENOTCACHED). Syntax transpile only.
