import {
  beginOperation,
  toast,
  operationError,
} from "../../shared/components/OperationFeedback";
import { FileText, FileDown } from "lucide-react";
import "./export-actions.css";
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../app/firebase";
export function ExportActions({
  kind,
  id,
  version,
}: {
  kind: "plans" | "reports";
  id: string;
  version: number;
}) {
  const [busy, B] = useState(false),
    [error, E] = useState("");
  async function run(format: "docx" | "pdf") {
    B(true);
    E("");
    const finish = beginOperation("Đang tạo tài liệu...");
    try {
      const call = httpsCallable<
        unknown,
        { base64: string; filename: string; mime: string }
      >(functions, "exportApprovedDocument", { timeout: 120000 });
      const { data } = await call({ kind, id, version, format });
      const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
      const file = new Blob([bytes], { type: data.mime });
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast("success", "Đã tạo tài liệu và yêu cầu tải xuống.");
    } catch (e) {
      operationError(e);
      E(e instanceof Error ? e.message : "Không thể xuất tài liệu");
    } finally {
      finish();
      B(false);
    }
  }
  return (
    <div className="export-actions">
      <button type="button" className="hh-export-word" disabled={busy} onClick={() => void run("docx")}>
        <FileText size={18} aria-hidden="true" /> Word V{version}
      </button>
      <button type="button" className="hh-export-pdf" disabled={busy} onClick={() => void run("pdf")}>
        <FileDown size={18} aria-hidden="true" /> PDF V{version}
      </button>
      {busy && <small role="status">Đang tạo tài liệu...</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
