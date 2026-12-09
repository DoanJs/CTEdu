import type {DocumentSnapshot} from 'firebase-admin/firestore';
export function personName(s:DocumentSnapshot):string {for(const key of ['fullName','displayName']){const v=s.get(key);if(typeof v==='string'&&v.trim()&&!v.includes('@')&&v!==s.id)return v.trim();}return 'Chưa cập nhật họ tên';}
