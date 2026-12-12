import {useEffect,useRef,useState} from 'react';
import {Download,FileArchive,ReceiptText,X} from 'lucide-react';
import {feeItems,type Receipt} from './FeeManagement';
import {operationError,toast} from '../../shared/components/OperationFeedback';
const money=(n:number)=>new Intl.NumberFormat('vi-VN').format(n)+' đ';
const month=(s:string)=>s.split('-').reverse().join('/');
const safe=(s:string)=>s.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_');
const filename=(r:Receipt)=>`Hoc-phi_${r.month}_${safe(r.childName)}_${safe(r.childId)}.png`;
type FeeItem={dailyRate:number;dailyMinutes?:number;hourlyRate?:number};
async function render(r:Receipt){
 const img=new Image();img.src=import.meta.env.BASE_URL+'fee-receipt-template.webp';await img.decode();
 const W=1472,H=1044,scale=img.width/W;
 const adjustment=r.adjustmentAmount??0;
 const items=(r.tuitionItems??[]) as FeeItem[],absences=(r.absenceItems??[]) as FeeItem[];
 const hours=(xs:FeeItem[],count:number)=>xs.length===count&&xs.every(x=>typeof x.dailyMinutes==='number'&&Number.isFinite(x.dailyMinutes)&&x.dailyMinutes>0)?xs.reduce((n,x)=>n+x.dailyMinutes!,0)/60:null;
 const planned=hours(items,r.plannedDays),absent=hours(absences,r.previousAbsentDays+(r.previousPartialDays??0));
 if(planned===null||absent===null)throw Error('Phiếu thiếu dữ liệu số giờ. Vui lòng tạo version học phí mới hoặc đối soát phiếu đã thanh toán trước khi xuất.');
 const fmt=(n:number)=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:4}).format(n);
 const rows=[{source:333,label:'Học sinh',value:r.childName},...(absent||r.deductionAmount?[{source:409,label:'Số giờ nghỉ tháng trước',value:fmt(absent)+' giờ'}]:[]),...(planned||r.grossAmount?[{source:485,label:'Số giờ can thiệp tháng mới',value:fmt(planned)+' giờ'}]:[]),...feeItems(r).filter(a=>a.amount!==0).map(a=>({source:485,label:a.name,value:(a.type==='add'?'+':'−')+money(a.amount)}))];
 const delta=(rows.length-3)*76;
 const c=document.createElement('canvas');c.width=img.width;c.height=Math.round((H+delta)*scale);const g=c.getContext('2d');if(!g)throw Error('Không hỗ trợ Canvas');g.scale(scale,scale);
 const slice=(x:number,y:number,w:number,h:number,dx=x,dy=y)=>g.drawImage(img,x*img.width/W,y*img.height/H,w*img.width/W,h*img.height/H,dx,dy,w,h);
 const fill=(x:number,y:number,w:number,h:number,color:string)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
 const text=(s:string,x:number,y:number,size:number,color:string,bold=false,align:CanvasTextAlign='left',max=1100)=>{g.font=`${bold?'600':'400'} ${size}px Arial, sans-serif`;g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y,max);};
 const pixel=document.createElement('canvas');pixel.width=img.width;pixel.height=img.height;const pg=pixel.getContext('2d',{willReadFrequently:true})!;pg.drawImage(img,0,0);const color=(x:number,y:number)=>{const d=pg.getImageData(Math.round(x*img.width/W),Math.round(y*img.height/H),1,1).data;return `rgb(${d[0]},${d[1]},${d[2]})`;};
 slice(0,0,W,333);fill(395,239,210,35,color(400,238));text('THÁNG '+month(r.month),499,263,23,'#24567c',true,'center',210);
 rows.forEach((row,i)=>{const y=333+i*76;slice(0,409,W,76,0,y);fill(113,y+2,1248,70,color(500,440));slice(114,row.source+10,47,49,114,y+10);text(row.label,175,y+45,28,'#425c70',false,'left',680);text(row.value,1337,y+46,32,'#193950',true,'right',650);if(i<rows.length-1){fill(113,y+74,1246,2,'#dce8ef');}});
 // Preserve rounded top/bottom edges of the original table and all static artwork.
 slice(0,333,W,8,0,333);slice(0,333,112,30);slice(1360,333,112,30);slice(0,530,112,23,0,530+delta);slice(1360,530,112,23,1360,530+delta);slice(0,553,W,25,0,553+delta);slice(0,578,W,H-578,0,578+delta);
 fill(120,634+delta,880,42,color(700,650));fill(1010,599+delta,345,73,color(1000,620));
 const groups=(xs:FeeItem[])=>{const map=new Map<number,number>();for(const x of xs){if(typeof x.hourlyRate!=='number'||!Number.isFinite(x.hourlyRate)||x.hourlyRate<0)throw Error('Phiếu thiếu đơn giá theo giờ. Vui lòng đối soát dữ liệu trước khi xuất.');map.set(x.hourlyRate,(map.get(x.hourlyRate)??0)+x.dailyMinutes!/60);}return map;};
 const current=groups(items),previous=groups(absences);
 const rates=new Set([...current.keys(),...previous.keys()]);
 const term=(h:number,rate:number)=>`${fmt(h)} giờ × ${money(rate)}/giờ`;
 const terms=(m:Map<number,number>)=>[...m].map(([rate,h])=>term(h,rate)).join(' + ');
 let formula:string;
 if(rates.size===1){const rate=[...rates][0];formula=term(planned-absent,rate);}else{const gross=terms(current)||'0 đ',deduct=terms(previous);formula=(current.size>1?`(${gross})`:gross)+(deduct?` − ${previous.size>1?`(${deduct})`:deduct}`:'');}
 if(!rates.size)formula='0 đ';
 if(adjustment)formula+=` ${adjustment>0?'+':'−'} ${money(Math.abs(adjustment))}`;
 const theoretical=[...current].reduce((n,[rate,h])=>n+rate*h,0)-[...previous].reduce((n,[rate,h])=>n+rate*h,0)+adjustment;
 const stored=items.reduce((n,x)=>n+x.dailyRate,0)-absences.reduce((n,x)=>n+x.dailyRate,0)+adjustment;
 if(stored!==r.totalAmount)throw Error('Chi tiết học phí không khớp tổng tiền đã lưu.');
 if(Math.abs(theoretical-stored)>0.000001){formula=money(r.grossAmount)+(r.deductionAmount?' − '+money(r.deductionAmount):'')+(adjustment?' '+(adjustment>0?'+':'−')+' '+money(Math.abs(adjustment)):'');}
 text(formula,122,665+delta,25,'#425c70',false,'left',870);text(money(r.totalAmount),1338,653+delta,55,'#193950',true,'right',345);
 return await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Không tạo được PNG')),'image/png'));
}
function download(b:Blob,name:string){const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
// ZIP STORE, UTF-8 names, CRC32; no dependency.
function crc(b:Uint8Array){let c=0xffffffff;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
async function zip(rows:Receipt[],progress:(n:number)=>void){const parts:BlobPart[]=[],central:BlobPart[]=[];let offset=0,size=0;for(const [i,r] of rows.entries()){const b=new Uint8Array(await (await render(r)).arrayBuffer()),n=new TextEncoder().encode(filename(r)),check=crc(b);const h=new Uint8Array(30),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,2048,true);v.setUint32(14,check,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);const d=new Uint8Array(46),w=new DataView(d.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,2048,true);w.setUint32(16,check,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);parts.push(h,n,b);central.push(d,n);offset+=h.length+n.length+b.length;size+=d.length+n.length;progress(i+1);}const e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,rows.length,true);v.setUint16(10,rows.length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);return new Blob([...parts,...central,e],{type:'application/zip'});}
export function FeeExport({receipt,onClose}:{receipt:Receipt;onClose:()=>void}){const ref=useRef<HTMLDialogElement>(null),[url,U]=useState(''),[blob,B]=useState<Blob>(),[error,E]=useState('');useEffect(()=>{ref.current?.showModal();let alive=true;let u='';render(receipt).then(b=>{if(alive){u=URL.createObjectURL(b);U(u);B(b);}}).catch(e=>{if(alive)E(String(e));});return()=>{alive=false;if(u)URL.revokeObjectURL(u);};},[receipt]);return <dialog ref={ref} className="ct-fee-dialog ct-export-modal" onCancel={onClose}><div className="ct-history-header"><ReceiptText size={26}/><div><h3>Phiếu học phí</h3><small>{receipt.childName} · {month(receipt.month)}</small></div><button aria-label="Đóng" onClick={onClose}><X size={20}/></button></div>{error?<p role="alert">{error}</p>:url?<img className="ct-export-preview" src={url} alt="Xem trước phiếu học phí"/>:<p role="status">Đang tạo ảnh…</p>}<button className="ct-export-button" disabled={!blob} onClick={()=>{if(blob)download(blob,filename(receipt));}}><Download size={18}/> Tải ảnh PNG</button></dialog>;}
export function FeeBulkExport({rows,disabled}:{rows:Receipt[];disabled:boolean}){const [busy,B]=useState(false),[count,C]=useState(0);async function run(){if(busy||!rows.length)return;B(true);C(0);try{download(await zip(rows,C),`CTEdu-Hoc-phi_${rows[0].month}.zip`);toast('success','Đã tạo ZIP phiếu học phí');}catch(e){operationError(e);}finally{B(false);}}return <button className="ct-export-button" disabled={disabled||busy||!rows.length} onClick={()=>void run()}><FileArchive size={18}/>{busy?`Đang xuất ${count}/${rows.length}`:`Tải ZIP (${rows.length} phiếu)`}</button>;}
