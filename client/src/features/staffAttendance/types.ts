export interface StaffShift {id:string;weekday:number;startMinute:number;endMinute:number;siteId:string}
export interface StaffSite {name:string;latitude:number;longitude:number;radiusMeters:number;maxAccuracyMeters:number;active:boolean}
export interface StaffPolicyVersion {version:number;effectiveFrom:string;shifts:StaffShift[];lateGraceMinutes:number;earlyGraceMinutes:number;timezone:'Asia/Ho_Chi_Minh'}
export interface StaffAssignment {staffId:string;policyId:string;enabled:boolean;deviceLimit:1}
