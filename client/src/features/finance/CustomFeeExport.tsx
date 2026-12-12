import {useEffect,useRef,useState} from 'react';
import {Download,ReceiptText,X} from 'lucide-react';
export type CustomExportReceipt={id:string;childName:string;title:string;month:string|null;items:{name:string;quantity:number;unit:string;unitPrice:number;type:'add'|'subtract';amount?:number}[];totalAmount:number;note:string;paymentDeadline:string};
const money=(n:number)=>n.toLocaleString('vi-VN')+' đ';
const fmt=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:10});
export async function renderCustomReceipt(r:CustomExportReceipt):Promise<Blob>{
 const img=new Image();img.src=import.meta.env.BASE_URL+'fee-receipt-template.webp';await img.decode();
 const W=1472,H=1044,scale=img.width/W;
 const rows=r.items.map(x=>({...x,value:Math.round(x.quantity*x.unitPrice)*(x.type==='subtract'?-1:1)}));
 if(rows.some(x=>!Number.isSafeInteger(x.value)||(x.amount!==undefined&&x.amount!==x.value))||rows.reduce((s,x)=>s+x.value,0)!==r.totalAmount)throw Error('Chi tiết khoản thu không khớp tổng tiền đã lưu.');
 const c=document.createElement('canvas');const g=c.getContext('2d');if(!g)throw Error('Không hỗ trợ Canvas');
 const wrap=(s:string,max:number,size:number,bold=false)=>{g.font=`${bold?'600':'400'} ${size}px Arial, sans-serif`;const out:string[]=[];for(const paragraph of s.split(/\r?\n/)){let line='';for(const ch of paragraph){if(line&&g.measureText(line+ch).width>max){out.push(line.trim());line='';}line+=ch;}out.push(line.trim());}return out;};
 const entries=[{label:'Họ và tên trẻ',value:r.childName,detail:'',source:333},...rows.filter(x=>x.value!==0).map(x=>({label:x.name,value:(x.value<0?'−':'')+money(Math.abs(x.value)),detail:x.quantity===1&&x.unit==='Khoản'?'':`${fmt(x.quantity)} ${x.unit} × ${money(x.unitPrice)}`,source:485}))];
 const layout=entries.map(x=>{const labels=wrap(x.label,650,28),values=wrap(x.value,510,30,true),details=x.detail?wrap(x.detail,650,22):[];return {...x,labels,values,details,height:Math.max(76,24+Math.max(labels.length*34+details.length*27,values.length*36))};});
 const notes=[...(r.paymentDeadline.length>85?wrap('Thời hạn thu: '+r.paymentDeadline,1240,25):[]),...(r.note.trim()?wrap('Ghi chú: '+r.note,1240,25):[])];
 const deadlines=r.paymentDeadline.length>85?['Xem thời hạn thu phía trên']:r.paymentDeadline.trim()?wrap(r.paymentDeadline,720,25,true):[];
 const tableHeight=layout.reduce((s,x)=>s+x.height,0),delta=tableHeight-228,noteHeight=notes.length?notes.length*32+30:0,deadlineExtra=0;
 c.width=img.width;c.height=Math.round((H+delta+noteHeight+deadlineExtra)*scale);g.scale(scale,scale);
 const slice=(x:number,y:number,w:number,h:number,dx=x,dy=y)=>g.drawImage(img,x*img.width/W,y*img.height/H,w*img.width/W,h*img.height/H,dx,dy,w,h);
 const pixel=document.createElement('canvas');pixel.width=img.width;pixel.height=img.height;const pg=pixel.getContext('2d',{willReadFrequently:true});if(!pg)throw Error('Không hỗ trợ Canvas');pg.drawImage(img,0,0);
 const color=(x:number,y:number)=>{const d=pg.getImageData(Math.round(x*img.width/W),Math.round(y*img.height/H),1,1).data;return `rgb(${d[0]},${d[1]},${d[2]})`;};
 const fill=(x:number,y:number,w:number,h:number,col:string)=>{g.fillStyle=col;g.fillRect(x,y,w,h);};
 const text=(s:string,x:number,y:number,size:number,col:string,bold=false,align:CanvasTextAlign='left',max=1200)=>{g.font=`${bold?'600':'400'} ${size}px Arial, sans-serif`;g.fillStyle=col;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y,max);};
 slice(0,0,W,333);
 // Clear the entire original title, including Vietnamese accents.
 fill(365,133,600,96,color(370,130));
 const title=r.title.toUpperCase().replace(/\s+/g,' ').trim();
 let titleSize=48;
 g.font=`600 ${titleSize}px Arial, sans-serif`;
 while(titleSize>12&&g.measureText(title).width>580){titleSize--;g.font=`600 ${titleSize}px Arial, sans-serif`;}
 text(title,374,181+titleSize*0.35,titleSize,'#193950',true,'left',580);
 fill(370,230,260,55,color(365,230));if(r.month){g.fillStyle='#ffffff';g.beginPath();g.roundRect(375,233,248,48,24);g.fill();text('THÁNG '+r.month.split('-').reverse().join('/'),499,264,23,'#24567c',true,'center',230);}
 let y=333;for(const row of layout){
  for(let k=0;k<row.height;k+=76){const h=Math.min(76,row.height-k);slice(0,409,W,h,0,y+k);}
  fill(113,y+2,1248,row.height-2,color(500,440));
  const labelHeight=row.labels.length*34+row.details.length*27;
  const labelTop=y+(row.height-labelHeight)/2;
  const valueTop=y+(row.height-row.values.length*36)/2;
  slice(114,row.source+10,47,49,114,y+(row.height-49)/2);
  row.labels.forEach((s,i)=>text(s,175,labelTop+26+i*34,28,'#425c70'));
  row.details.forEach((s,i)=>text(s,175,labelTop+row.labels.length*34+21+i*27,22,'#425c70'));
  row.values.forEach((s,i)=>text(s,1337,valueTop+27+i*36,30,'#193950',true,'right',510));
  y+=row.height;if(y<333+tableHeight)fill(113,y-2,1246,2,'#dce8ef');
 }
 slice(0,333,W,8);slice(0,333,112,30);slice(1360,333,112,30);slice(0,530,112,23,0,530+delta);slice(1360,530,112,23,1360,530+delta);slice(0,553,W,25,0,553+delta);slice(0,578,W,112,0,578+delta);
 fill(115,585+delta,1245,94,color(700,650));text('TỔNG SỐ TIỀN',122,638+delta,28,'#24567c',true);text(money(r.totalAmount),1338,653+delta,55,'#193950',true,'right',345);
 if(noteHeight){fill(0,690+delta,W,noteHeight,color(20,690));fill(90,690+delta,1290,noteHeight,'#ffffff');notes.forEach((s,i)=>text(s,122,720+delta+i*32,25,'#425c70'));}
 const shift=delta+noteHeight;
 // Keep the original payment block and QR as a single unscaled image slice.
 slice(0,690,W,H-690,0,690+shift+deadlineExtra);
 if(deadlineExtra){fill(0,690+shift,W,deadlineExtra,color(20,690));fill(90,690+shift,1290,deadlineExtra,'#ffffff');}
 const p=shift+deadlineExtra;
 fill(120,729+p,990,37,color(500,750));text('Thông tin thanh toán',122,759+p,32,'#193950',true);
 fill(120,783+p,1000,33,color(500,790));
 if(deadlines.length){text('Thời hạn thu',122,807+p,23,'#425c70');const size=Math.min(25,Math.floor(36/deadlines.length));deadlines.forEach((s,i)=>text(s,330,790+p+size+i*size,size,'#193950',true,'left',720));}
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Không tạo được PNG')),'image/png'));
}
export function CustomFeeExport({receipt,onClose}:{receipt:CustomExportReceipt;onClose:()=>void}){const ref=useRef<HTMLDialogElement>(null),[url,U]=useState(''),[error,E]=useState('');useEffect(()=>{ref.current?.showModal();let alive=true,u='';renderCustomReceipt(receipt).then(b=>{if(alive){u=URL.createObjectURL(b);U(u);}}).catch(e=>{if(alive)E(e instanceof Error?e.message:String(e));});return()=>{alive=false;if(u)URL.revokeObjectURL(u);};},[receipt]);return <dialog ref={ref} className="ct-fee-dialog ct-export-modal" onCancel={onClose}><div className="ct-history-header"><ReceiptText size={26}/><div><h3>{receipt.title}</h3><small>{receipt.childName}</small></div><button aria-label="Đóng" onClick={onClose}><X size={20}/></button></div>{error?<p role="alert">{error}</p>:url?<img className="ct-export-preview" src={url} alt="Xem trước phiếu thu"/>:<p role="status">Đang tạo ảnh…</p>}<button className="ct-export-button" disabled={!url} onClick={()=>{const a=document.createElement('a');a.href=url;a.download=`${receipt.title}_${receipt.childName}_${receipt.id}.png`.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_');document.body.append(a);a.click();a.remove();}}><Download size={18}/> Tải ảnh PNG</button></dialog>;}
