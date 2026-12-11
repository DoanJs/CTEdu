Add to existing functions/src/index.ts (do not overwrite):
export {getStaffAttendanceSummary,getStaffAttendanceEvidence} from './staffAttendance/summary';
Deploy only these two callables. No rules or engine changes.
Historical assignment inferred from audit strictly before day; same-day changes or missing history marked unknown. Current day incomplete includes future shifts. No payroll, edits, export or realtime in this patch. Current site names, not historical names. Max 100 staff. Refresh manually. Evidence signed URL 120s. No audit of viewing yet.
