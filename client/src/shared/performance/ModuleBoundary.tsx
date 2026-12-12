import {Component,type ReactNode} from 'react';
import {LoaderCircle,RefreshCw} from 'lucide-react';
export function ModuleLoading(){return <div role="status" aria-live="polite" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,padding:24}}><LoaderCircle size={20} className="hh-welcome-spin"/> Đang tải chức năng…</div>}
type Props={children:ReactNode;resetKey?:string};
export class ModuleBoundary extends Component<Props,{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidUpdate(prev:Props){if(this.state.failed&&prev.resetKey!==this.props.resetKey)this.setState({failed:false});}
 render(){return this.state.failed?<div role="alert" style={{padding:24}}><p>Không thể mở chức năng. Kiểm tra kết nối hoặc tải lại ứng dụng.</p><button type="button" onClick={()=>window.location.reload()}><RefreshCw size={16}/> Tải lại ứng dụng</button></div>:this.props.children;}
}
