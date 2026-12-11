export interface Service {version:number; effectiveFrom:string; fee:number; dailyMinutes:number; billingMode:string; mode:string; boardingFee:number}
export interface Attendance {date:string; status:string; hours?:number; totalHours?:number; serviceVersionId?:string|null; serviceVersion?:number|null}
export const defaultWeekdays=[1,2,3,4,5];
export function monthDates(month:string){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||Number(month.slice(0,4))<2000)throw Error('Tháng không hợp lệ');const [y,m]=month.split('-').map(Number);return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`);}
export function previousMonth(month:string){monthDates(month);const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);}
export function weekdaysOf(value:unknown){if(!Array.isArray(value)||!value.length||value.some(x=>!Number.isInteger(x)||x<0||x>6))throw Error('Lịch học không hợp lệ');return [...new Set<number>(value)].sort((a,b)=>a-b);}
export function calculate(month:string,weekdays:number[],versions:Service[],attendance:Attendance[]){
 const week=weekdaysOf(weekdays),prev=previousMonth(month), sorted=[...versions].sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.version-a.version);
 const resolve=(date:string)=>sorted.find(v=>v.effectiveFrom<=date);
 const rate=(v:Service)=>{if(v.mode!=='individual'||v.billingMode!=='hourly')throw Error('Cần xác nhận cách tính học phí tháng/bán trú/kết hợp');if(!Number.isFinite(v.fee)||v.fee<0||!Number.isFinite(v.dailyMinutes)||v.dailyMinutes<=0)throw Error('Đơn giá hoặc thời lượng không hợp lệ');return Math.round(v.fee*v.dailyMinutes/60);};
 const scheduled=(m:string)=>monthDates(m).filter(d=>week.includes(new Date(d+'T00:00:00Z').getUTCDay()));
 const eligible=(m:string)=>scheduled(m).filter(d=>resolve(d));
 const rows=new Map(attendance.map(a=>[a.date,a]));
 const item=(date:string,v:Service)=>({date,version:v.version,dailyRate:rate(v),dailyMinutes:v.dailyMinutes,hourlyRate:v.fee});
 // Full-month forecast: backfill only from the earliest version effective by month end.
 const first=sorted.filter(v=>v.effectiveFrom<=monthDates(month).at(-1)!).at(-1);
 if(!first)throw Error('Không có dịch vụ hiệu lực trong tháng');
 const tuitionItems=scheduled(month).map(d=>item(d,resolve(d)??first));
 const isPresent=(a?:Attendance)=>a?.status==='present'||a?.status==='boarding';
 const prior=eligible(prev);
 const observed=attendance.filter(a=>a.date.startsWith(prev+'-')&&scheduled(prev).includes(a.date)&&isPresent(a));
 const attended=scheduled(prev).filter(d=>isPresent(rows.get(d)));
 const actualMinutes=(a?:Attendance)=>{if(!isPresent(a))return 0;const h=a?.totalHours??a?.hours;if(typeof h!=='number'||!Number.isFinite(h)||h<0)throw Error('Thiếu thời lượng điểm danh '+a?.date);return Math.round(h*60);};
 const absenceItems=prior.flatMap(d=>{const a=rows.get(d);const pinned=a?.serviceVersionId?sorted.find(v=>'v'+v.version===a.serviceVersionId):a?.serviceVersion!=null?sorted.find(v=>v.version===a.serviceVersion):undefined;if((a?.serviceVersionId||a?.serviceVersion!=null)&&!pinned)throw Error('Không tìm thấy version điểm danh '+d);const v=pinned??resolve(d)!;const actual=actualMinutes(a),missing=Math.max(0,v.dailyMinutes-actual);if(!missing)return [];return [{...item(d,v),dailyMinutes:missing,registeredMinutes:v.dailyMinutes,actualMinutes:actual,dailyRate:Math.round(v.fee*missing/60),status:isPresent(a)?'partial':a?.status??'unmarked'}];});
 const grossAmount=tuitionItems.reduce((s,x)=>s+x.dailyRate,0),deductionAmount=absenceItems.reduce((s,x)=>s+x.dailyRate,0);
 const plannedMinutes=tuitionItems.reduce((s,x)=>s+x.dailyMinutes,0),previousDeductedMinutes=absenceItems.reduce((s,x)=>s+x.dailyMinutes,0);
 return {month,previousMonth:prev,weekdays:week,plannedDays:tuitionItems.length,plannedMinutes,previousDeductedMinutes,tuitionItems,previousPlannedDays:new Set([...prior,...attended]).size,previousAttendedDays:attended.length,previousAttendedHours:observed.reduce((n,a)=>n+actualMinutes(a)/60,0),previousAbsentDays:absenceItems.filter(x=>x.status!=='partial').length,previousPartialDays:absenceItems.filter(x=>x.status==='partial').length,absenceItems,unmarkedDays:absenceItems.filter(x=>x.status==='unmarked').map(x=>x.date),outsideScheduleDays:attendance.filter(a=>isPresent(a)&&!scheduled(prev).includes(a.date)).map(a=>a.date),grossAmount,deductionAmount,totalAmount:grossAmount-deductionAmount};
}
