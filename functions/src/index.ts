import {initializeApp} from 'firebase-admin/app';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {activeUser} from './security/access';
initializeApp();
export const getSession=onCall({region:'asia-southeast1'},async request=>{if(!request.auth)throw new HttpsError('unauthenticated','Login required');const u=await activeUser(request.auth.uid);return {uid:request.auth.uid,displayName:u.displayName,globalPermissions:u.globalPermissions || []};});

export {saveChild,setChildMembership,registerChildAccount,getChildServiceHistory} from "./children";
export {seedTargetFields,saveBankEntry} from './targets';
export {mutateCart} from './cart';

export {reviewTargetContribution} from './contributions';
export {mutatePlan} from './plans';

export {mutateReport} from './reports';
export {exportApprovedDocument} from './exports';

export {getParentDocuments,getParentDocument} from "./parent";
export {saveAttendance,getAttendanceTeachers,getAttendanceHistoryNames} from './attendance';

export {mutateSubstitute} from './substitutes';

export {manageAccount} from "./administration";

export {getAdminAudit} from "./adminAudit";

export {manageMedia} from "./media";
export {notifyPlan,notifyReport,notifySubstitute,notifyMedia,notifyMembership,resolveNotification,readNotifications} from './notifications';

export {getDocumentPeople,getDocumentHistoryPeople} from "./documentPeople";

export {managePushDevice,dispatchPushNotification} from './push';

export {generateReportNote} from './reportAI';
export {getParentDocumentPage} from "./parent";
export {manageStaffAttendanceConfig} from './staffAttendanceConfig';

export {manageStaffFaceReference} from './staffFaceReference';

export {
  validateStaffFace,
  manageStaffPasskey,
  startStaffAttendance,
  verifyStaffPasskey,
  finishStaffAttendance,
} from "./staffAttendance/engine";

export {
  getStaffAttendanceSummary,
  getStaffAttendanceEvidence,
} from "./staffAttendance/summary";

export {
  correctStaffAttendance
} from "./staffAttendance/summary";

export {
  getStaffAttendanceAudit
} from "./staffAttendance/summary";

export {
  remindStaffAttendance,
  notifyStaffAttendanceCorrection
} from "./staffAttendance/reminders";
export {generateFeeReceipts,previewFeeCalculation,updateFeeReceipt,getFeeVersionHistory,getFeeVersionReceipts,restoreFeeVersion,setFeePayment,getFeeReceiptAudit} from "./finance/receipts";

export {listCustomFeeReceipts,saveCustomFeeReceipt,setCustomFeePayment,getCustomFeeAudit} from './finance/customReceipts';

export {seedAssessmentDomains,listAssessmentFoundation} from "./assessment/foundation";

export {listAssessmentBank,saveAssessmentDomain,saveAssessmentSuggestion,importAssessmentSuggestions} from "./assessment/bank";

export {getAssessmentEditorOptions,getAssessmentDraft,saveAssessmentDraft} from "./assessment/editor";

export {changeAssessmentStatus,listAssessmentHistory,getAssessmentVersion} from "./assessment/history";
export { exportAssessmentDocument } from "./assessment/export";
