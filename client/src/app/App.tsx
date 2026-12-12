import {timed} from "../shared/performance/monitor";
import {FEATURES} from '../config/features';
import {ParentPortalDisabled} from '../features/parent/ParentPortalDisabled';
import {Eye,EyeOff,Mail,LockKeyhole,LogIn,LoaderCircle,ShieldCheck,AlertCircle} from 'lucide-react';
import {LoginScenery} from '../features/auth/LoginScenery';
import '../features/auth/login-welcome.css';
import {ConnectionScreen} from '../features/auth/ConnectionScreen';
import {logoutWithPush} from "../features/push/push";

import {lazy,Suspense,useState,type FormEvent} from 'react';
import {ModuleBoundary} from '../shared/performance/ModuleBoundary';
import {signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {httpsCallable} from 'firebase/functions';
import {auth,functions} from './firebase';
import {useAuth} from '../features/auth/AuthProvider';
import {Studio} from '../layouts/Studio';
const ParentPortal = lazy(() => timed("module.ParentPortal", () => import("../features/parent/ParentPortal")).then(m => ({ default: m.ParentPortal })));
export function App(){const {user,profile,loading,error}=useAuth();const [email,E]=useState(''),[password,P]=useState(''),[message,M]=useState(''),[busy,B]=useState(false),[showPassword,setShowPassword]=useState(false);
async function login(e:FormEvent){e.preventDefault();B(true);M('');try{await signInWithEmailAndPassword(auth,email,password);P('');}catch{M('Đăng nhập thất bại. Kiểm tra thông tin tài khoản.');}finally{B(false);}}
if(loading)return <ConnectionScreen/>;
if(user&&profile&&profile.roleIds?.includes('parent')&&!profile.roleIds.includes('teacher')&&!profile.globalPermissions?.includes('users.manage'))return FEATURES.parentPortal ? <ModuleBoundary key={user.uid}><Suspense fallback={<ConnectionScreen/>}><ParentPortal key={user.uid}/></Suspense></ModuleBoundary> : <ParentPortalDisabled key={user.uid}/>;
if(user&&profile)return <Studio key={user.uid} name={profile.fullName||profile.displayName} preview={profile.globalPermissions?.includes('users.manage')===true} logout={()=>void logoutWithPush()} check={async()=>{try{await httpsCallable(functions,'getSession')();return 'Kết nối server thành công';}catch{return 'Kiểm tra server thất bại';}}}/>;
return <main className="hh-welcome"><div className="hh-welcome-shell"><section className="hh-welcome-scene"><div className="hh-welcome-brand"><img src="/cotrinh-logo.png" alt="Logo Cô Trinh"/><span>CTEdu · Cô Trinh</span></div><h2>Mỗi bước nhỏ,<br/>một hành trình lớn.</h2><p>Đồng hành cùng sự phát triển của trẻ, kết nối gia đình và giáo viên.</p><LoginScenery/></section><section className="hh-welcome-panel"><div className="hh-welcome-heading"><img src="/cotrinh-logo.png" alt="Logo Cô Trinh"/><h1>Lớp Can Thiệp Sớm <strong>Cô Trinh</strong></h1><p>Chào mừng bạn trở lại!</p></div>{user?<><p role="alert">{error}</p><button className="hh-welcome-submit" onClick={()=>void logoutWithPush()}>Đăng xuất</button></>:<form onSubmit={login}><label htmlFor="hh-email">Email</label><div className="hh-welcome-field"><Mail size={19} aria-hidden="true"/><input id="hh-email" type="email" autoComplete="username" placeholder="Nhập email của bạn" required value={email} onChange={e=>E(e.target.value)}/></div><label htmlFor="hh-password">Mật khẩu</label><div className="hh-welcome-field"><LockKeyhole size={19} aria-hidden="true"/><input id="hh-password" type={showPassword?'text':'password'} autoComplete="current-password" placeholder="Nhập mật khẩu" required value={password} onChange={e=>P(e.target.value)}/><button type="button" className="hh-welcome-eye" aria-label={showPassword?'Ẩn mật khẩu':'Hiện mật khẩu'} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>{message&&<div className="hh-welcome-error" role="alert"><AlertCircle size={18}/>{message}</div>}<button className="hh-welcome-submit" disabled={busy}>{busy?<LoaderCircle className="hh-welcome-spin" size={19}/>:<LogIn size={19}/>} {busy?'Đang đăng nhập…':'Đăng nhập'}</button></form>}<div className="hh-welcome-foot"><ShieldCheck size={16}/> Hệ thống quản lý giáo dục Cô Trinh</div></section></div></main>}
