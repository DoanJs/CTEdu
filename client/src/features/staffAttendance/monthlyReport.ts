export type ReportEvent={action:string;recordedAt:number|null;lateMinutes:number;earlyMinutes:number;manual?:boolean};
export type ReportShift={id:string;siteName:string;startMinute:number;endMinute:number;events:ReportEvent[];corrections?:{id:string;mode:string}[]};
export type ReportPerson={id:string;name:string;days:{date:string;future:boolean;known:boolean;shifts:ReportShift[]}[]};
const minutes=(n:number)=>Number.isFinite(n)?Math.max(0,n):0;
export function shiftMetrics(s:ReportShift){
 const a=s.events.find(e=>e.action==='checkIn'),b=s.events.find(e=>e.action==='checkOut');
 const start=a?.recordedAt,end=b?.recordedAt;
 const complete=typeof start==='number'&&typeof end==='number'&&Number.isFinite(start)&&Number.isFinite(end)&&end>=start;
 return {a,b,complete,actual:complete?(end!-start!)/60000:0,planned:minutes(s.endMinute-s.startMinute),missing:2-Number(!!a)-Number(!!b),invalid:!!a&&!!b&&!complete};
}
export function monthlyMetrics(p:ReportPerson){
 const m={days:0,fullDays:0,shifts:0,complete:0,missing:0,planned:0,actual:0,lateCount:0,late:0,earlyCount:0,early:0,manual:0,adjusted:0,unknown:0,invalid:0};
 for(const d of p.days){if(d.future)continue;if(!d.known)m.unknown++;if(d.known&&d.shifts.length){m.days++;if(d.shifts.every(s=>shiftMetrics(s).complete))m.fullDays++;}
 for(const s of d.shifts){const x=shiftMetrics(s);if(d.known){m.shifts++;m.planned+=x.planned;m.missing+=x.missing;}if(x.complete){m.complete++;m.actual+=x.actual;}if(x.invalid)m.invalid++;
 for(const e of [x.a,x.b])if(e){const l=minutes(e.lateMinutes),r=minutes(e.earlyMinutes);m.late+=l;m.early+=r;m.lateCount+=Number(l>0);m.earlyCount+=Number(r>0);m.manual+=Number(!!e.manual);}
 m.adjusted+=(s.corrections??[]).filter(c=>c.mode!=='restore').length;
 }}return m;
}
const hours=(n:number)=>Math.round(n/60*100)/100;
export const reportHeaders=['Nhân sự','Ngày dự kiến','Ngày đủ','Ca dự kiến','Ca đủ (ghi nhận)','Lượt thiếu','Giờ dự kiến','Giờ thực tế','Lần muộn','Phút muộn','Lần về sớm','Phút về sớm','Lượt thủ công','Điều chỉnh hiệu lực','Ngày chưa rõ lịch','Ca sai giờ'];
export function reportRow(p:ReportPerson){const m=monthlyMetrics(p);return [p.name,m.days,m.fullDays,m.shifts,m.complete,m.missing,hours(m.planned),hours(m.actual),m.lateCount,m.late,m.earlyCount,m.early,m.manual,m.adjusted,m.unknown,m.invalid];}
const clock=(n:number|null|undefined)=>typeof n==='number'&&Number.isFinite(n)?new Date(n).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false}):'';
export async function exportMonthlyReport(people:ReportPerson[],month:string,scope:string){
 const {Workbook}=await import('exceljs');const wb=new Workbook();
 const summary=wb.addWorksheet('Tổng hợp'), detail=wb.addWorksheet('Chi tiết ca'), notes=wb.addWorksheet('Ghi chú');
 summary.addRow(reportHeaders);people.forEach(p=>summary.addRow(reportRow(p)));
 detail.addRow(['Nhân sự','Ngày','Cơ sở','Ca','Lịch rõ','Vào','Ra','Nguồn vào','Nguồn ra','Giờ dự kiến','Giờ thực tế','Lượt thiếu','Phút muộn','Phút về sớm','Trạng thái']);
 for(const p of people)for(const d of p.days){if(d.future)continue;if(!d.shifts.length){if(!d.known)detail.addRow([p.name,d.date,'','','Không','','','','','','','','','','Chưa rõ lịch']);continue;}for(const s of d.shifts){const x=shiftMetrics(s);detail.addRow([p.name,d.date,s.siteName,`${Math.floor(s.startMinute/60)}:${String(s.startMinute%60).padStart(2,'0')} – ${Math.floor(s.endMinute/60)}:${String(s.endMinute%60).padStart(2,'0')}`,d.known?'Có':'Không',clock(x.a?.recordedAt),clock(x.b?.recordedAt),x.a?(x.a.manual?'Admin':'Gốc'):'',x.b?(x.b.manual?'Admin':'Gốc'):'',d.known?hours(x.planned):null,x.complete?hours(x.actual):null,d.known?x.missing:null,x.a?.lateMinutes??0,x.b?.earlyMinutes??0,x.invalid?'Sai thứ tự giờ':x.complete?'Đủ': 'Thiếu']);}}
 notes.addRows([['Tháng',month],['Phạm vi',scope],['Xuất lúc',new Date().toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})],['Quy tắc','Không tính ngày tương lai; hôm nay có thể chưa đến giờ chấm.'],['Lịch chưa rõ','Không tính dự kiến hoặc lượt thiếu; giờ thực tế vẫn tính nếu đủ cặp hợp lệ.'],['Giờ thực tế','Tổng thời gian vào–ra từng ca, chưa áp dụng quy tắc tính lương, làm thêm hoặc nghỉ giữa ca.'],['Nguồn','Dữ liệu hiệu lực tại lần tải bảng gần nhất; không phải bảng lương đã chốt.'],['Lịch','Ca tổng hợp có thể bao gồm ca ghi nhận từ phiên bản lịch cũ.']]);
 for(const sheet of [summary,detail,notes]){sheet.views=[{state:'frozen',ySplit:1}];sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF28648C'}};sheet.columns.forEach((c,i)=>{c.width=sheet===notes?(i===0?22:100):i===0?28:19;});if(sheet!==notes)sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:sheet.columnCount}};}
 const buffer=await wb.xlsx.writeBuffer();const blob=new Blob([new Uint8Array(buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`CTEdu-Cham-cong-${month}.xlsx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
