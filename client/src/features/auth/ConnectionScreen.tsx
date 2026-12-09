import { useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck, RefreshCw, WifiOff } from "lucide-react";
import "./connection.css";
export function ConnectionScreen() {
  const [slow, setSlow] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10000);
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return (
    <main className="hh-connect">
      <div className="hh-connect-inner">
        <header className="hh-connect-brand">
          <img src="/cotrinh-logo.png" alt="Logo Cô Trinh" width="88" height="88" />
          <h1>
            Lớp Can Thiệp Sớm <span>Cô Trinh</span>
          </h1>
          {/* <p>CTEdu · Hệ thống quản lý giáo dục</p> */}
        </header>
        <section className="hh-connect-card" aria-busy="true">
          <div className="hh-connect-spinner">
            {online ? (
              <LoaderCircle size={44} aria-hidden="true" />
            ) : (
              <WifiOff size={38} aria-hidden="true" />
            )}
          </div>
          <div role="status" aria-live="polite">
            <h2 style={{textAlign: "center", width: "100%", margin: "auto"}}>{online ? "Đang kết nối hệ thống..." : "Chưa có kết nối mạng"}</h2>
            <p>
              {!online
                ? "Vui lòng kiểm tra Wi-Fi hoặc dữ liệu di động."
                : slow
                  ? "Kết nối đang mất nhiều thời gian hơn dự kiến. Bạn có thể kiểm tra mạng hoặc thử tải lại."
                  : "CTEdu đang chuẩn bị không gian làm việc của bạn. Vui lòng chờ trong giây lát."}
            </p>
          </div>
          <div className="hh-connect-progress" aria-hidden="true">
            <span />
          </div>
          {(slow || !online) && (
            <button type="button" onClick={() => window.location.reload()}>
              <RefreshCw size={16} /> Tải lại trang
            </button>
          )}
          <small>
            <ShieldCheck size={16} /> Kết nối bảo mật
          </small>
        </section>
        <footer>
          CTEdu · Cô Trinh
          <br />
          Đồng hành cùng sự phát triển của trẻ
        </footer>
      </div>
    </main>
  );
}
