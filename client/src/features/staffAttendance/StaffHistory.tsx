import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { History, X, Image, RotateCcw } from "lucide-react";
import { db, functions } from "../../app/firebase";
import type { StaffShift } from "./types";
type Schedule = {
  version: number;
  effectiveFrom: string;
  shifts: StaffShift[];
  lateGraceMinutes: number;
  earlyGraceMinutes: number;
  updatedAt?: unknown;
  updatedBy?: string;
};
type Props = {
  kind: "policy" | "assignment" | "face";
  staffId: string;
  policyId: string;
  person: (id: string) => string;
  policies: { id: string; name: string }[];
  sites: { id: string; name: string }[];
  close: () => void;
  restore: (d: Schedule) => void;
};
const date = (v: any) => {
  const n = typeof v === "number" ? v : v?.toMillis?.();
  return typeof n === "number"
    ? new Date(n).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "Không rõ";
};
const time = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export function StaffHistory(p: Props) {
  const [rows, R] = useState<any[]>([]),
    [loading, L] = useState(true),
    [error, E] = useState(""),
    [latest, V] = useState(0),
    [photo, P] = useState<{ version: number; url: string } | null>(null),
    [viewing, B] = useState(false);
  useEffect(() => {
    let live = true;
    L(true);
    E("");
    R([]);
    P(null);
    async function load() {
      try {
        if (p.kind === "face") {
          const r = await httpsCallable<
            object,
            { versions: any[]; latestVersion: number }
          >(
            functions,
            "manageStaffFaceReference",
          )({ action: "history", staffId: p.staffId });
          if (live) {
            R(r.data.versions);
            V(r.data.latestVersion);
          }
        } else {
          const snap = await getDocs(
            p.kind === "policy"
              ? collection(
                  db,
                  "staffAttendancePolicies",
                  p.policyId,
                  "versions",
                )
              : query(
                  collection(db, "staffAttendanceConfigAudit"),
                  where(
                    "path",
                    "==",
                    `staffAttendanceAssignments/${p.staffId}`,
                  ),
                ),
          );
          const data = snap.docs.map((x) => ({ ...x.data(), id: x.id }) as any);
          if (live)
            R(
              p.kind === "policy"
                ? data.sort((a, b) => b.version - a.version)
                : data
                    .filter((x) => x.action === "assignment")
                    .sort(
                      (a, b) =>
                        (b.createdAt?.toMillis?.() ?? 0) -
                        (a.createdAt?.toMillis?.() ?? 0),
                    ),
            );
        }
      } catch (e) {
        if (live) E(e instanceof Error ? e.message : "Không tải được lịch sử");
      } finally {
        if (live) L(false);
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [p.kind, p.staffId, p.policyId]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") p.close();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [p.close]);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
    active = rows.find((x) => x.effectiveFrom <= today)?.version;
  const policyName = (id: string) =>
    p.policies.find((x) => x.id === id)?.name || id || "Chưa phân công";
  const assignment = (a: any) =>
    a
      ? `${policyName(a.policyId)} · ${a.enabled ? "Cho phép chấm công" : "Tắt chấm công"}`
      : "Không có dữ liệu trước thay đổi";
  async function view(version: number) {
    B(true);
    E("");
    P(null);
    try {
      const r = await httpsCallable<object, { url: string }>(
        functions,
        "manageStaffFaceReference",
      )({ action: "view", staffId: p.staffId, version });
      P({ version, url: r.data.url });
    } catch (e) {
      E(e instanceof Error ? e.message : "Không tải được ảnh");
    } finally {
      B(false);
    }
  }
  return (
    <div className="sa-history-overlay" onClick={p.close}>
      <section
        className="sa-history-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Lịch sử"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3>
            <History size={20} />{" "}
            {p.kind === "policy"
              ? "Lịch sử lịch làm việc"
              : p.kind === "assignment"
                ? "Lịch sử phân công"
                : "Lịch sử khuôn mặt"}
          </h3>
          <button autoFocus onClick={p.close} aria-label="Đóng">
            <X size={20} />
          </button>
        </header>
        <p>
          {p.kind === "policy" ? policyName(p.policyId) : p.person(p.staffId)}
        </p>
        {loading && <p>Đang tải lịch sử…</p>}
        {error && (
          <p role="alert" className="sa-history-error">
            {error}
          </p>
        )}
        {!loading && !error && !rows.length && <p>Chưa có lịch sử được lưu.</p>}
        {p.kind === "assignment" && (
          <p className="sa-history-note">
            Lịch sử trước bản cập nhật chỉ có thông tin sau khi lưu. Không suy
            đoán dữ liệu cũ bị thiếu.
          </p>
        )}
        {rows.map((r, i) => (
          <article key={r.id ?? r.version}>
            {p.kind === "policy" ? (
              <>
                <strong>
                  V{r.version} ·{" "}
                  {r.version === active
                    ? "Đang áp dụng"
                    : r.effectiveFrom > today
                      ? "Sắp áp dụng"
                      : "Phiên bản cũ"}
                </strong>
                <p>
                  Hiệu lực: {r.effectiveFrom} · {date(r.updatedAt)}
                </p>
                <p>Người lưu: {p.person(r.updatedBy || "")}</p>
                <p>
                  Đi muộn: {r.lateGraceMinutes} phút · Về sớm:{" "}
                  {r.earlyGraceMinutes} phút
                </p>
                <details>
                  <summary>Xem {r.shifts?.length ?? 0} ca làm việc</summary>
                  {(r.shifts ?? []).map((s: StaffShift) => (
                    <p key={s.id}>
                      {s.weekday === 7 ? "Chủ nhật" : `Thứ ${s.weekday + 1}`} ·{" "}
                      {time(s.startMinute)} – {time(s.endMinute)} ·{" "}
                      {p.sites.find((x) => x.id === s.siteId)?.name || s.siteId}
                    </p>
                  ))}
                </details>
                {rows[i + 1] && (
                  <p className="sa-history-note">
                    So với V{rows[i + 1].version}:{" "}
                    {JSON.stringify(r.shifts) !==
                    JSON.stringify(rows[i + 1].shifts)
                      ? "Ca làm việc thay đổi. "
                      : "Ca làm việc không đổi. "}
                    {r.lateGraceMinutes !== rows[i + 1].lateGraceMinutes
                      ? `Đi muộn ${rows[i + 1].lateGraceMinutes} → ${r.lateGraceMinutes} phút. `
                      : ""}
                    {r.earlyGraceMinutes !== rows[i + 1].earlyGraceMinutes
                      ? `Về sớm ${rows[i + 1].earlyGraceMinutes} → ${r.earlyGraceMinutes} phút.`
                      : ""}
                  </p>
                )}
                <button onClick={() => p.restore(r)}>
                  <RotateCcw size={15} /> Dùng lịch này tạo phiên bản mới
                </button>
              </>
            ) : p.kind === "assignment" ? (
              <>
                <strong>{date(r.createdAt)}</strong>
                <p>Người thực hiện: {p.person(r.actorId || "")}</p>
                <p>Trước: {assignment(r.before)}</p>
                <p>Sau: {assignment(r.after)}</p>
              </>
            ) : (
              <>
                <strong>
                  V{r.version} ·{" "}
                  {r.version === latest ? "Ảnh hiện tại" : "Ảnh lịch sử"}
                </strong>
                <p>
                  {r.status === "validated"
                    ? "Đã từng xác thực"
                    : "Chưa xác thực"}{" "}
                  · {date(r.createdAt)}
                </p>
                <p>Người đăng ký: {p.person(r.createdBy || "")}</p>
                <button disabled={viewing} onClick={() => void view(r.version)}>
                  <Image size={15} /> Xem ảnh V{r.version}
                </button>
                {photo !== null && photo.version === r.version && (
                  <img
                    className="sa-photo"
                    src={photo.url}
                    alt={`Ảnh đăng ký V${r.version}`}
                  />
                )}
              </>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
