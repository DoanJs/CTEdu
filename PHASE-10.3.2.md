# Phase 10.3.2 backend preview — keep feature flag false
Copy functions/src/staffAttendance into project. Install dependency at root:
`npm install -w functions @simplewebauthn/server@13`
Append to functions/src/index.ts:
```ts
export {validateStaffFace,manageStaffPasskey,startStaffAttendance,verifyStaffPasskey,finishStaffAttendance} from './staffAttendance/engine';
```
Set FACE_AI_URL secret to https://ctedu-face-ai-sqjbpdrjva-as.a.run.app. Existing MEDIA_CONFIG reused. Build before deploy. Verify runtime service account invoker. Deploy only these five functions. Existing Firestore rules must deny direct access to staffFaceReferences (including embeddings), staffAttendanceSessions and staffAttendanceCredentials. No client changes. Do not enable production yet.
API: validateStaffFace {staffId}; manageStaffPasskey {action:status/start/finish/approve/revoke,staffId?,sessionId?,response?}; startStaffAttendance {action:list} or {action:checkIn/checkOut,shiftId,location:{lat,lng,accuracy}}; verifyStaffPasskey {sessionId,response}; finishStaffAttendance {sessionId,image,location}. WebAuthn browser v13 on production origin only. Admin validation of existing R2 reference is separate from upload. Admin approval required. No live test, no liveness, no physical-device guarantee. Failed/abandoned processing sessions require new session; orphan R2 cleanup not implemented; no deletion on ambiguous commit. Check-out independent of check-in in preview. No backend enable switch yet; do not deploy finish to production until adding server-side gate and testing. GPS client reported, not tamper proof. No evidence view endpoint yet. No full build verified.
