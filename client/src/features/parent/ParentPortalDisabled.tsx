import {LockKeyhole,LogOut} from 'lucide-react';
import {useState} from 'react';
import {logoutWithPush} from '../push/push';
import './parent-disabled.css';
export function ParentPortalDisabled(){
 const [busy,setBusy]=useState(false);
 async function leave(){setBusy(true);try{await logoutWithPush();}finally{setBusy(false);}}
 return <main className="hh-parent-disabled"><section className="hh-parent-disabled-card"><img src="/cotrinh-logo.png" alt="Logo Cô Trinh"/><small>Lớp Can Thiệp Sớm Cô Trinh</small><span className="hh-parent-disabled-icon"><LockKeyhole size={34}/></span><h1>Cổng thông tin phụ huynh</h1><p>Tính năng dành cho phụ huynh hiện chưa được mở. Quý phụ huynh vui lòng liên hệ Trung tâm để được hỗ trợ.</p><button type="button" disabled={busy} onClick={()=>void leave()}><LogOut size={19}/> {busy?'Đang đăng xuất…':'Đăng xuất'}</button></section></main>;
}
