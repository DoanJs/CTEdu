import {timed} from "../shared/performance/monitor";


import { FEATURES } from "../config/features";
import {
  UsersRound,
  Menu,
  X,
  UserRound,
  Plus,
  Filter,
  Search as SearchIcon,
  Heart,
  SquarePen,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  PauseCircle,
  CircleStop,
  ArrowLeft,
  CircleCheck,
  IdCard,
} from "lucide-react";
import { UserAvatar } from "../shared/components/UserIdentity";
import "./students.css";
import { AppIcon } from "../shared/components/AppIcon";
import { NotificationCenter } from "../features/notifications/NotificationCenter";
import { Navigate, useNavigate } from "react-router-dom";


import {
  Substitutes,
  useSubstitutes,
  TeachingSummary,
} from "../features/attendance/Substitutes";

import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../app/firebase";





import { useAuth } from "../features/auth/AuthProvider";
import { useChildren, type Child } from "../features/children/useChildren";

import { lazy, Suspense, useEffect, useState } from "react";
import { ModuleBoundary, ModuleLoading } from "../shared/performance/ModuleBoundary";

import {
  Link,
  NavLink,
  Route,
  Routes,
  useParams,
  useLocation,
} from "react-router-dom";
const AssessmentHome = lazy(() => timed("module.AssessmentHome", () => import("../features/assessment/AssessmentHome")).then(m => ({ default: m.AssessmentHome })));
const FeeManagement = lazy(() => timed("module.FeeManagement", () => import("../features/finance/FeeManagement")).then(m => ({ default: m.FeeManagement })));
const MediaGallery = lazy(() => timed("module.MediaGallery", () => import("../features/media/MediaGallery")).then(m => ({ default: m.MediaGallery })));
const Administration = lazy(() => timed("module.Administration", () => import("../features/administration/Administration")).then(m => ({ default: m.Administration })));
const Attendance = lazy(() => timed("module.Attendance", () => import("../features/attendance/Attendance")).then(m => ({ default: m.Attendance })));
const PendingWorkspace = lazy(() => timed("module.PendingWorkspace", () => import("../features/approvals/PendingWorkspace")).then(m => ({ default: m.PendingWorkspace })));
const Reports = lazy(() => timed("module.Reports", () => import("../features/reports/Reports")).then(m => ({ default: m.Reports })));
const Plans = lazy(() => timed("module.Plans", () => import("../features/plans/Plans")).then(m => ({ default: m.Plans })));
const TargetCart = lazy(() => timed("module.TargetCart", () => import("../features/targetCart/TargetCart")).then(m => ({ default: m.TargetCart })));
const TargetBank = lazy(() => timed("module.TargetBank", () => import("../features/targetBank/TargetBank")).then(m => ({ default: m.TargetBank })));
const ChildEditor = lazy(() => timed("module.ChildEditor", () => import("../features/children/ChildrenPanel")).then(m => ({ default: m.ChildEditor })));
const StaffAttendancePage = lazy(() => timed("module.StaffAttendancePage", () => import("../features/staffAttendance/StaffAttendancePage")).then(m => ({ default: m.StaffAttendancePage })));
const names = [
  "Minh Khang",
  "Bảo Ngọc",
  "Gia Huy",
  "Hà My",
  "Đức Anh",
  "Khánh An",
  "Tuấn Kiệt",
  "Phương Vy",
  "Minh Quân",
  "Ngọc Hân",
  "Anh Tú",
  "Thảo Nhi",
  "Hoàng Long",
  "Mai Anh",
  "Đăng Khoa",
  "Bảo Trâm",
  "Vĩnh Phúc",
  "Nhật Hân",
];
const fields = [
  "Ngôn ngữ hiểu",
  "Ngôn ngữ diễn đạt",
  "Nhận thức",
  "Vận động tinh",
  "Tập trung chú ý",
  "Hành vi",
  "Vận động thô",
  "Phát âm",
  "Khác",
];
const icons = ["💬", "📣", "🧩", "🧸", "🧠", "💗", "🏃", "🎨", "•••"];
const colors = [
  "#ffe4ed",
  "#f9e5f5",
  "#fff3cc",
  "#eee5ff",
  "#e6f5d8",
  "#ffe8d9",
  "#dff3ff",
  "#d8edfc",
  "#f2e5ff",
];
const childNav = [
  ["bank", "◎", "Ngân hàng mục tiêu"],
  ["plans", "▤", "Kế hoạch can thiệp"],
  ["reports", "▥", "Báo cáo tháng"],
  ["pending", "✉", "Chờ duyệt"],
  ["cart", "♧", "Giỏ mục tiêu"],
  ["media", "▧", "Tư liệu"],
].filter(([key]) => FEATURES.media || key !== "media");
const homeNav = [
  ["/", "♙", "Danh sách trẻ"],
  ["/attendance", "▣", "Điểm danh trẻ"],
  ["/substitutes", "↔", "Dạy thay"],
  ["/teaching-hours", "▥", "Giờ dạy"],
  ["/staff-attendance", "◷", "Chấm công nhân sự"],
  ["/fees", "wallet", "Học phí"],
  ["/assessment", "assessment", "Đánh giá đầu vào"],
  ["/admin", "⚙", "Quản trị"],
];
const goals = [
  "Trẻ chú ý nhìn vào tranh/đồ vật khi được gọi tên, đạt 8/10 cơ hội, duy trì 3 ngày.",
  "Trẻ hiểu và thực hiện được yêu cầu 1 bước, đạt 8/10 cơ hội.",
  "Trẻ hiểu và thực hiện được yêu cầu 2 bước.",
  "Trẻ hiểu các câu hỏi WH đơn giản.",
  "Trẻ hiểu nội dung hội thoại ngắn và trả lời phù hợp.",
];
const strategies = [
  "Sử dụng tranh/đồ vật quen thuộc. Gọi tên rõ ràng, chờ 3–5 giây.",
  "Sử dụng lời nói ngắn, rõ ràng, kèm cử chỉ.",
  "Nói chậm, nhấn mạnh thứ tự.",
  "Sử dụng tranh tình huống, hình ảnh thực tế.",
  "Tạo tình huống gần gũi, gợi ý bằng câu hỏi mở.",
];
function childAge(birthDate: string) {
  const birth = new Date(birthDate + "T00:00:00");
  const now = new Date();
  if (!birthDate || Number.isNaN(birth.getTime()) || birth > now)
    return "Chưa cập nhật tuổi";
  const months =
    (now.getFullYear() - birth.getFullYear()) * 12 +
    now.getMonth() -
    birth.getMonth() -
    (now.getDate() < birth.getDate() ? 1 : 0);
  return `${Math.floor(months / 12)} tuổi ${months % 12} tháng`;
}
function Search({
  value,
  onChange,
  placeholder = "Tìm kiếm...",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      className="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
function Students({
  rows,
  loading,
  error,
  manage,
}: {
  rows: Child[];
  loading: boolean;
  error: string;
  manage: boolean;
}) {
  const [q, Q] = useState(""),
    [filter, F] = useState("all"),
    [page, P] = useState(0),
    [favorites, S] = useState<string[]>([]),
    [edit, E] = useState<Child | null | undefined>(undefined);
  const statuses = [
    { key: "all", label: "Tất cả", Icon: Filter },
    { key: "active", label: "Đang can thiệp", Icon: Heart },
    { key: "paused", label: "Tạm dừng", Icon: PauseCircle },
    { key: "ended", label: "Kết thúc", Icon: CircleStop },
  ];
  const normalize = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase();
  const filtered = rows
    .filter(
      (r) =>
        normalize(r.name).includes(normalize(q.trim())) &&
        (filter === "all" || r.status === filter),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width: 760px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 760px)");
    const update = () => {
      setCompact(mq.matches);
      P(0);
    };
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const size = compact ? 4 : 18,
    total = Math.ceil(filtered.length / size),
    current = Math.min(page, Math.max(0, total - 1));
  return (
    <section className="hh-student-directory">
      <div className="sd-heading">
        <div className="sd-heading-icon">
          <UsersRound />
        </div>
        <div>
          <h2>Danh sách trẻ</h2>
          <p>Quản lý hồ sơ can thiệp · {rows.length} trẻ</p>
        </div>
      </div>
      <div className="ct-directory-toolbar">
        <div className="sd-filters">
          {statuses
            .filter(
              (x) =>
                x.key !== "ended" || rows.some((r) => r.status === "ended"),
            )
            .map(({ key, label, Icon }) => (
              <button
                key={key}
                className={
                  "sd-filter " + key + (filter === key ? " is-selected" : "")
                }
                aria-pressed={filter === key}
                onClick={() => {
                  F(key);
                  P(0);
                }}
              >
                <Icon />
                <span>
                  {label} (
                  {key === "all"
                    ? rows.length
                    : rows.filter((r) => r.status === key).length}
                  )
                </span>
              </button>
            ))}
        </div>
        <div className="sd-search-row">
          <label className="sd-search">
            <SearchIcon />
            <input
              aria-label="Tìm theo tên trẻ"
              placeholder="Tìm theo tên trẻ..."
              value={q}
              onChange={(e) => {
                Q(e.target.value);
                P(0);
              }}
            />
          </label>
          {manage && (
            <button className="primary sd-add" onClick={() => E(null)}>
              <Plus /> Thêm trẻ
            </button>
          )}
        </div>
      </div>
      {loading && <p>Đang tải...</p>}
      {error && <p role="alert">{error}</p>}
      <div className="sd-grid">
        {filtered.slice(current * size, (current + 1) * size).map((r) => {
          const status =
            statuses.find((x) => x.key === r.status) ?? statuses[0];
          const Icon = status.Icon;
          return (
            <article className="sd-card" key={r.id}>
              <div className="sd-card-top">
                <span className={"sd-status " + r.status}>
                  <Icon />
                  {status.label}
                </span>
                <div className="sd-actions">
                  {manage && (
                    <button
                      aria-label={`Chỉnh sửa hồ sơ ${r.name}`}
                      title="Chỉnh sửa hồ sơ"
                      onClick={() => E(r)}
                    >
                      <SquarePen />
                    </button>
                  )}
                  <button
                    aria-label={`Yêu thích ${r.name}`}
                    aria-pressed={favorites.includes(r.id)}
                    onClick={() =>
                      S((a) =>
                        a.includes(r.id)
                          ? a.filter((x) => x !== r.id)
                          : [...a, r.id],
                      )
                    }
                  >
                    <Heart
                      fill={favorites.includes(r.id) ? "currentColor" : "none"}
                    />
                  </button>
                </div>
              </div>
              <Link className="sd-profile" to={`/children/${r.id}/bank`}>
                <UserAvatar name={r.name} id={r.id} avatarUrl={r.avatarUrl} />
                <div>
                  <strong>{r.name}</strong>
                  <small>
                    <CalendarDays />
                    {r.birthDate
                      ? r.birthDate.split("-").reverse().join("/")
                      : "Chưa cập nhật ngày sinh"}
                  </small>
                </div>
              </Link>
              <Link className="sd-open" to={`/children/${r.id}/bank`}>
                Xem hồ sơ <ChevronRight />
              </Link>
            </article>
          );
        })}
      </div>
      {!loading && !filtered.length && (
        <p className="sd-empty">Không tìm thấy trẻ.</p>
      )}
      {total > 1 && (
        <div className="sd-pagination">
          <button
            aria-label="Trang trước"
            disabled={current === 0}
            onClick={() => P(current - 1)}
          >
            <ChevronLeft />
          </button>
          <span>
            <span className="ct-page-dots">
              {Array.from({ length: total }, (_, i) => (
                <button
                  key={i}
                  aria-label={`Trang ${i + 1}`}
                  aria-current={i === current ? "page" : undefined}
                  onClick={() => P(i)}
                />
              ))}
            </span>
          </span>
          <button
            aria-label="Trang sau"
            disabled={current + 1 >= total}
            onClick={() => P(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {edit !== undefined && (
        <Suspense fallback={<ModuleLoading />}><ChildEditor child={edit} close={() => E(undefined)} /></Suspense>
      )}
    </section>
  );
}
function Bank({
  cart,
  setCart,
  isCart = false,
}: {
  cart: number[];
  setCart: (v: number[]) => void;
  isCart?: boolean;
}) {
  const [field, F] = useState(0),
    [q, Q] = useState(""),
    [level, L] = useState("all"),
    [selected, S] = useState<number[]>([]),
    [expanded, X] = useState<number[]>([]);
  const ids = (isCart ? cart : field === 0 ? [0, 1, 2, 3, 4] : []).filter(
    (i) =>
      goals[i].toLowerCase().includes(q.toLowerCase()) &&
      (level === "all" || level === String(i < 2 ? 1 : i < 4 ? 2 : 3)),
  );
  const chosen = selected.filter((i) => ids.includes(i));
  return (
    <>
      <div className="toolbar">
        <h2>{isCart ? "♧ Giỏ mục tiêu" : "◎ Ngân hàng mục tiêu"}</h2>
        <Search value={q} onChange={Q} placeholder="Tìm mục tiêu..." />
        {!isCart && (
          <select
            aria-label="Level"
            value={level}
            onChange={(e) => L(e.target.value)}
          >
            <option value="all">Tất cả level</option>
            {[1, 2, 3].map((i) => (
              <option key={i} value={i}>
                Level {i}
              </option>
            ))}
          </select>
        )}
      </div>
      {!isCart && (
        <div className="domains">
          {fields.map((f, i) => (
            <button
              key={f}
              style={{ background: colors[i] }}
              className={field === i ? "domain active" : "domain"}
              onClick={() => {
                F(i);
                S([]);
              }}
            >
              <span>
                <AppIcon symbol={icons[i]} />
              </span>
              <b>{f}</b>
              <small>{i === 0 ? 5 : 0} mục tiêu</small>
            </button>
          ))}
        </div>
      )}
      <div className="table-wrap">
        <table className={isCart ? "cart-table" : ""}>
          <thead>
            <tr>
              <th>
                <input
                  aria-label="Chọn tất cả"
                  type="checkbox"
                  checked={ids.length > 0 && chosen.length === ids.length}
                  onChange={(e) => S(e.target.checked ? ids : [])}
                />
              </th>
              <th>STT</th>
              {isCart && <th>Lĩnh vực</th>}
              <th>Level</th>
              <th>Mục tiêu</th>
              <th className="strategy">Phương pháp / Chiến lược</th>
              {isCart && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {ids.map((i, n) => (
              <tr key={i}>
                <td>
                  <input
                    aria-label={`Chọn mục tiêu ${n + 1}`}
                    type="checkbox"
                    checked={selected.includes(i)}
                    onChange={(e) =>
                      S(
                        e.target.checked
                          ? [...selected, i]
                          : selected.filter((x) => x !== i),
                      )
                    }
                  />
                </td>
                <td>{n + 1}</td>
                {isCart && <td>{fields[0]}</td>}
                <td>
                  <span className={"level l" + (i < 2 ? 1 : i < 4 ? 2 : 3)}>
                    L{i < 2 ? 1 : i < 4 ? 2 : 3}
                  </span>
                </td>
                <td>
                  {goals[i]}
                  <button
                    className="mobile-detail"
                    onClick={() =>
                      X((a) =>
                        a.includes(i) ? a.filter((x) => x !== i) : [...a, i],
                      )
                    }
                  >
                    {" "}
                    {expanded.includes(i) ? "Ẩn" : "Chi tiết ›"}
                  </button>
                  {expanded.includes(i) && (
                    <p className="mobile-strategy">{strategies[i]}</p>
                  )}
                </td>
                <td className="strategy">{strategies[i]}</td>
                {isCart && (
                  <td>
                    <button
                      onClick={() => setCart(cart.filter((x) => x !== i))}
                    >
                      <AppIcon symbol="trash" /> Xóa
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!ids.length && <p className="empty">Chưa có mục tiêu mẫu.</p>}
      </div>
      <div className="actionbar">
        <b>
          Đã chọn: <em>{chosen.length}</em> mục tiêu
        </b>
        {isCart ? (
          <button
            disabled={!chosen.length}
            onClick={() => {
              setCart(cart.filter((i) => !chosen.includes(i)));
              S([]);
            }}
          >
            Xóa chọn
          </button>
        ) : (
          <button
            disabled={!chosen.length}
            onClick={() => {
              setCart([...new Set([...cart, ...chosen])]);
              S([]);
            }}
          >
            <AppIcon symbol="＋" /> Thêm vào giỏ mục tiêu
          </button>
        )}
        <button className="primary" disabled>
          <AppIcon symbol="✓" /> Chọn vào kế hoạch
        </button>
      </div>
    </>
  );
}
function Documents({
  kind,
  name,
}: {
  kind: "plans" | "reports" | "pending";
  name: string;
}) {
  const [q, Q] = useState(""),
    [tab, T] = useState(false);
  const pending = kind === "pending",
    report = kind === "reports";
  const title = pending
    ? "Chờ duyệt"
    : report
      ? "Báo cáo tháng"
      : "Kế hoạch can thiệp";
  const months = pending ? [10, 10] : [10, 9, 8, 7, 6, 5, 4, 3];
  return (
    <>
      <div className="toolbar">
        <h2>
          {pending ? "✉" : report ? "▥" : "▤"} {title}
        </h2>
        {pending ? (
          <div className="tabs">
            <button className={!tab ? "selected" : ""} onClick={() => T(false)}>
              Đang chờ duyệt (2)
            </button>
            <button className={tab ? "selected" : ""} onClick={() => T(true)}>
              Đã duyệt
            </button>
          </div>
        ) : (
          <>
            <Search
              value={q}
              onChange={Q}
              placeholder="Tìm theo tháng, năm..."
            />
            <button className={report ? "yellow" : "primary"} disabled>
              <AppIcon symbol="＋" /> {report ? "Tạo báo cáo" : "Tạo kế hoạch"}
            </button>
          </>
        )}
      </div>
      <div className={"documents " + (pending ? "pending" : "")}>
        {(!pending || !tab) &&
          months
            .map((m, i) => ({ m, i }))
            .filter(({ m }) => `${m}/2026`.includes(q))
            .map(({ m, i }) => (
              <article
                key={i}
                className={
                  "document " + (report || pending ? "clipboard" : "notebook")
                }
                style={{
                  background: pending ? "#fff5cd" : colors[i % colors.length],
                }}
              >
                <div className="binding" />
                <div className="doc-icon">
                  {report || (pending && i === 0) ? "📊" : "📝"}
                </div>
                <div>
                  <h3>
                    {report || (pending && i === 0) ? "Báo cáo" : "Kế hoạch"}{" "}
                    Tháng {String(m).padStart(2, "0")}/2026
                  </h3>
                  <p>
                    <AppIcon symbol="♙" /> Trẻ: {name}
                  </p>
                  <p>
                    <AppIcon symbol="♧" /> GV thực hiện: Cô Mai
                  </p>
                  <p>
                    <AppIcon symbol="▣" /> {pending ? "Ngày gửi" : "Ngày duyệt"}
                    : 01/{m}/2026
                  </p>
                  {pending && <span className="status">Đang chờ duyệt</span>}
                </div>
                <span className="decoration">✦</span>
              </article>
            ))}
      </div>
      {pending && tab && (
        <p className="empty">Chưa có tài liệu mẫu đã duyệt.</p>
      )}
    </>
  );
}
function ChildStatus({ child }: { child: Child }) {
  const status = child.status;
  const Icon =
    status === "active"
      ? CircleCheck
      : status === "paused"
        ? PauseCircle
        : status === "ended"
          ? CircleStop
          : IdCard;
  return (
    <span className={`ct-child-status ${status}`}>
      <Icon size={13} />
      {status === "active"
        ? "Đang can thiệp"
        : status === "paused"
          ? "Tạm dừng"
          : status === "ended"
            ? "Kết thúc"
            : "Chưa cập nhật"}
    </span>
  );
}
function ChildPage({
  rows,
  loading,
  preview,
}: {
  rows: Child[];
  loading: boolean;
  preview: boolean;
}) {
  const { profile } = useAuth();
  const [editing, setEditing] = useState(false);
  const bankAccess =
    preview ||
    profile?.roleIds?.includes("teacher") ||
    profile?.globalPermissions?.includes("targets.read");
  const { id = "", section = "bank" } = useParams();
  useEffect(() => setEditing(false), [id, section]);
  const child = rows.find((c) => c.id === id);
  if (!child)
    return (
      <p>
        {loading ? "Đang tải..." : "Không tìm thấy trẻ hoặc không có quyền."}{" "}
        <Link to="/">Quay lại</Link>
      </p>
    );
  if (section === "media" && !FEATURES.media)
    return <Navigate replace to={`/children/${encodeURIComponent(id)}/bank`} />;

  return (
    <>
      <div className="crumb ct-child-crumb">
        <Link to="/">
          <ArrowLeft size={17} /> Danh sách trẻ
        </Link>
        <ChevronRight size={14} />
        <Link to={`/children/${encodeURIComponent(id)}/profile`}>
          {child.name}
        </Link>
        <ChevronRight size={14} />
        <strong>
          {section === "profile"
            ? "Hồ sơ trẻ"
            : childNav.find(([key]) => key === section)?.[2] ||
              "Không tìm thấy trang"}
        </strong>
      </div>
      <Link
        className="mobile-child ct-child-context"
        to={`/children/${encodeURIComponent(id)}/profile`}
      >
        <UserAvatar
          name={child.name}
          id={child.id}
          avatarUrl={child.avatarUrl}
        />
        <div>
          <b>{child.name}</b>
          <small>
            <CalendarDays size={14} /> {childAge(child.birthDate)}
          </small>
          <ChildStatus child={child} />
        </div>
        <ChevronRight className="ct-context-arrow" size={20} />
      </Link>
      {editing && profile?.globalPermissions.includes("children.update") && (
        <Suspense fallback={<ModuleLoading />}><ChildEditor key={id} child={child} close={() => setEditing(false)} /></Suspense>
      )}
      {section === "profile" ? (
        <section className="ct-profile-panel">
          <div className="ct-profile-title">
            <h2>
              <IdCard /> Hồ sơ trẻ
            </h2>
            {profile?.globalPermissions.includes("children.update") && (
              <button className="primary" onClick={() => setEditing(true)}>
                <SquarePen size={17} /> Chỉnh sửa
              </button>
            )}
          </div>
          <div className="ct-profile-details">
            <UserAvatar
              name={child.name}
              id={child.id}
              avatarUrl={child.avatarUrl}
            />
            <div>
              <h3>{child.name}</h3>
              <ChildStatus child={child} />
              <dl>
                <dt>Ngày sinh</dt>
                <dd>
                  {child.birthDate
                    ? child.birthDate.split("-").reverse().join("/")
                    : "Chưa cập nhật"}
                </dd>
                <dt>Tuổi</dt>
                <dd>{childAge(child.birthDate)}</dd>
              </dl>
            </div>
          </div>
          <div className="ct-profile-links">
            <Link to="/">
              <ArrowLeft size={17} /> Đổi trẻ
            </Link>
            {bankAccess && (
              <Link to={`/children/${encodeURIComponent(id)}/bank`}>
                <AppIcon symbol="◎" /> Ngân hàng mục tiêu{" "}
                <ChevronRight size={16} />
              </Link>
            )}
          </div>
        </section>
      ) : section === "media" && FEATURES.media && bankAccess ? (
        <MediaGallery key={id} childId={id} />
      ) : section === "bank" && bankAccess ? (
        <TargetBank key={id} childId={id} />
      ) : section === "cart" && bankAccess ? (
        <TargetCart key={id} childId={id} />
      ) : section === "reports" && bankAccess ? (
        <Reports
          key={id}
          childId={id}
          name={child.name}
          childAvatar={child.avatarUrl}
        />
      ) : section === "pending" && bankAccess ? (
        <PendingWorkspace
          key={id}
          childId={id}
          name={child.name}
          childAvatar={child.avatarUrl}
        />
      ) : section === "plans" && bankAccess ? (
        <Plans
          key={id + section}
          childId={id}
          name={child.name}
          childAvatar={child.avatarUrl}
        />
      ) : !preview ? (
        <p>
          Ngày sinh: {child.birthDate || "Chưa cập nhật"}. Các module chuyên môn
          chưa mở.
        </p>
      ) : (
        <>
          <div className="demo-label">
            Dữ liệu chuyên môn minh họa · Không lưu Firestore
          </div>
          {section === "cart" ? (
            <p className="empty">
              Giỏ mục tiêu sẽ kết nối ngân hàng thật ở Phase 06.
            </p>
          ) : section === "plans" ||
            section === "reports" ||
            section === "pending" ? (
            <Documents key={id + section} kind={section} name={child.name} />
          ) : (
            <p>Không tìm thấy trang.</p>
          )}
        </>
      )}
    </>
  );
}
export function Studio({
  name,
  preview,
  logout,
  check,
}: {
  name: string;
  preview: boolean;
  logout: () => void;
  check: () => Promise<string>;
}) {
  const { profile, user } = useAuth();
  const teacher = profile?.roleIds?.includes("teacher");
  const feeAccess = !!(preview && profile?.roleIds?.includes("admin"));
  const navigate = useNavigate();
  const loc = useLocation();
  const { rows, loading, error } = useChildren(loc.pathname !== "/staff-attendance");
  const subs = useSubstitutes(
    ["/attendance", "/substitutes", "/teaching-hours"].includes(loc.pathname),
    loc.pathname === "/staff-attendance",
  );
  const match = loc.pathname.match(/^\/children\/([^/]+)\//);
  const id = match?.[1];
  const child = rows.find((c) => c.id === id);
  const [cartBadge, setCartBadge] = useState<{ id: string; count: number }>({
    id: "",
    count: 0,
  });
  const workspaceAccess = !!(preview || teacher);
  useEffect(() => {
    setCartBadge({ id: id ?? "", count: 0 });
    if (!id || !child || !workspaceAccess) return;
    let alive = true;
    const stop = onSnapshot(
      collection(db, "carts", id, "items"),
      (snap) => {
        if (alive) setCartBadge({ id, count: snap.size });
      },
      () => {
        if (alive) setCartBadge({ id, count: 0 });
      },
    );
    return () => {
      alive = false;
      stop();
    };
  }, [id, !!child, workspaceAccess]);
  const [drawer, setDrawer] = useState(false);
  const [menu, M] = useState(false),
    [msg, S] = useState("");
  useEffect(() => {
    setDrawer(false);
    M(false);
  }, [loc.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawer]);
  const [pendingCounts, PC] = useState({
    id: "",
    plans: 0,
    reports: 0,
    plansRevision: 0,
    reportsRevision: 0,
  });
  useEffect(() => {
    PC({
      id: id ?? "",
      plans: 0,
      reports: 0,
      plansRevision: 0,
      reportsRevision: 0,
    });
    if (!id || !child || !workspaceAccess) return;
    const stops = (["plans", "reports"] as const).map((kind) =>
      onSnapshot(
        query(collection(db, kind), where("childId", "==", id)),
        (snap) =>
          PC((prev) => ({
            ...prev,
            id,
            [kind]: snap.docs.filter((d) => d.data().status === "pending")
              .length,
            [kind + "Revision"]: snap.docs.filter(
              (d) => d.data().status === "revision_required",
            ).length,
          })),
        () => PC((prev) => ({ ...prev, [kind]: 0, [kind + "Revision"]: 0 })),
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [id, !!child, workspaceAccess, profile]);
  const pendingCount =
    pendingCounts.id === id ? pendingCounts.plans + pendingCounts.reports : 0;
  const pendingBadge = (p: string) => {
    const n =
      p === "/substitutes"
        ? subs.rows.filter((x) =>
            profile?.globalPermissions?.includes("attendance.write")
              ? ["pending", "accepted"].includes(x.status)
              : (x.toTeacherId === user?.uid && x.status === "pending") ||
                (x.fromTeacherId === user?.uid && x.status === "accepted"),
          ).length
        : p.endsWith("/pending")
          ? pendingCount
          : pendingCounts.id !== id
            ? 0
            : p.endsWith("/plans")
              ? pendingCounts.plansRevision
              : p.endsWith("/reports")
                ? pendingCounts.reportsRevision
                : 0;
    return n > 0 ? (
      <b
        className="pending-count"
        aria-label={
          p === "/substitutes"
            ? `${n} ca cần xử lý`
            : `${n} tài liệu ${p.endsWith("/pending") ? "chờ duyệt" : "cần chỉnh sửa"}`
        }
      >
        {n}
      </b>
    ) : null;
  };
  // const nav =
  //   child && workspaceAccess
  //     ? childNav.map(([p, i, t]) => [`/children/${id}/${p}`, i, t])
  //     : preview
  //       ? homeNav
  //       : teacher
  //         ? homeNav.slice(0, 4)
  //         : homeNav.slice(0, 1);

  const visibleHomeNav = homeNav.filter(
    ([p]) => (FEATURES.staffAttendance || p !== "/staff-attendance") && (p !== "/fees" || feeAccess) && (p !== "/assessment" || feeAccess),
  );

  const nav =
    child && workspaceAccess
      ? childNav.map(([p, i, t]) => [`/children/${id}/${p}`, i, t])
      : preview
        ? visibleHomeNav
        : teacher
          ? visibleHomeNav.filter(([p]) => p !== "/admin")
          : visibleHomeNav.slice(0, 1);

  return (
    <div
      className={
        "shell ct-shell" +
        (drawer ? " ct-drawer-open" : "") +
        (child ? " ct-child-shell" : "")
      }
    >
      <header>
        <button
          className="ct-menu-toggle"
          aria-label={drawer ? "Đóng menu" : "Mở menu"}
          aria-expanded={drawer}
          onClick={() => setDrawer((v) => !v)}
        >
          {drawer ? <X /> : <Menu />}
        </button>
        <Link className="brand" to="/">
          <span className="brand-mark">
            <img
              src="/cotrinh-logo.png"
              alt="Logo Cô Trinh"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                borderRadius: "50%",
                display: "block",
              }}
            />
          </span>
          <span>
            Lớp Can Thiệp Sớm <em>Cô Trinh</em>
          </span>
        </Link>
        {/* <div className="">
          ☀️ <span>🌈</span> ☁️
        </div> */}
        <div className="account">
          <NotificationCenter
  onOpen={(n) =>
    navigate(
      n.kind === "staffAttendance"
        ? "/staff-attendance"
        : n.kind === "staffAttendanceAdmin"
          ? "/admin"
          : n.kind === "substitutes"
            ? `/substitutes?notice=${encodeURIComponent(n.entityId)}`
            : `/children/${encodeURIComponent(n.childId)}/${n.kind === "children" ? "bank" : n.kind}?notice=${encodeURIComponent(n.entityId)}`,
    )
  }
/>
          <button aria-label="Tài khoản" onClick={() => M(!menu)}>
            <UserRound /> <span>{name}</span>
          </button>
          {menu && (
            <div className="account-menu">
              <button onClick={async () => S(await check())}>
                Kiểm tra kết nối server
              </button>
              <button onClick={logout}>Đăng xuất</button>
              <small role="status">{msg}</small>
            </div>
          )}
        </div>
      </header>
      {
        <>
          {drawer && (
            <button
              className="ct-drawer-backdrop"
              aria-label="Đóng menu"
              onClick={() => setDrawer(false)}
            />
          )}
          <aside>
            {child && (
              <Link
                className="child-profile ct-child-context"
                to={`/children/${encodeURIComponent(child.id)}/profile`}
              >
                <UserAvatar
                  name={child.name}
                  id={child.id}
                  avatarUrl={child.avatarUrl}
                />
                <div>
                  <b>{child.name}</b>
                  <small>
                    <CalendarDays size={14} /> {childAge(child.birthDate)}
                  </small>
                  <ChildStatus child={child} />
                </div>
                <ChevronRight className="ct-context-arrow" size={16} />
              </Link>
            )}
            <nav>
              {nav.map(([p, i, t]) => (
                <NavLink end key={p} to={p}>
                  <span>
                    <AppIcon symbol={i} />
                  </span>
                  <span className="ct-nav-label" title={t}>
                    {t}
                  </span>
                  {pendingBadge(p)}
                  {p.endsWith("/cart") &&
                    cartBadge.id === id &&
                    cartBadge.count > 0 && (
                      <b
                        className="pending-count"
                        aria-label={`${cartBadge.count} mục tiêu`}
                      >
                        {cartBadge.count}
                      </b>
                    )}
                </NavLink>
              ))}
            </nav>
            <div
              className="garden"
              aria-hidden="true"
              style={{
                background: "none",
                padding: "20px 8px 12px",
                flexShrink: 0,
              }}
            >
              <img
                src="/sidebar-children.webp"
                alt=""
                width={480}
                height={439}
                style={{
                  display: "block",
                  width: "100%",
                  maxWidth: 180,
                  height: "auto",
                  margin: "0 auto",
                  objectFit: "contain",
                }}
              />
            </div>
          </aside>
          <main className="content">
            <ModuleBoundary resetKey={loc.pathname}><Suspense fallback={<ModuleLoading />}><Routes>
              <Route
                path="/"
                element={
                  <Students
                    rows={rows}
                    loading={loading}
                    error={error}
                    manage={preview}
                  />
                }
              />
              <Route
                path="/children/:id/:section"
                element={
                  <ChildPage rows={rows} loading={loading} preview={preview} />
                }
              />
              <Route
                path="/attendance"
                element={<Attendance rows={rows} substitutes={subs.rows} />}
              />
              <Route
                path="/substitutes"
                element={<Substitutes rows={subs.rows} error={subs.error} />}
              />
              <Route
                path="/teaching-hours"
                element={
                  <TeachingSummary children={rows} requests={subs.rows} />
                }
              />
              <Route path="/assessment" element={feeAccess ? <AssessmentHome/> : <p>Không có quyền.</p>} />
              <Route path="/fees" element={feeAccess ? <FeeManagement children={rows}/> : <p>Không có quyền.</p>} />
              <Route
                path="/admin"
                element={
                  preview ? (
                    <Administration children={rows} />
                  ) : (
                    <p>Không có quyền.</p>
                  )
                }
              />
              <Route
                path="*"
                element={<Link to="/">Quay lại danh sách trẻ</Link>}
              />

              <Route
                path="/staff-attendance"
                element={
                  FEATURES.staffAttendance &&
                  profile?.roleIds?.some(
                    (r) => r === "teacher" || r === "admin",
                  ) ? (
                    <StaffAttendancePage key={user?.uid} />
                  ) : (
                    <p>Chưa mở chức năng.</p>
                  )
                }
              />
            </Routes></Suspense></ModuleBoundary>
          </main>
          <nav className="bottom-nav">
            {nav
              .filter(
                ([p]) =>
                  child || !["/substitutes", "/teaching-hours"].includes(p),
              )
              .map(([p, i, t]) => (
                <NavLink end key={p} to={p}>
                  <span>
                    <AppIcon symbol={i} />
                  </span>
                  {child
                    ? (
                        {
                          bank: "Ngân hàng mục tiêu",
                          plans: "Kế hoạch",
                          reports: "Báo cáo",
                          pending: "Chờ duyệt",
                          cart: "Giỏ mục tiêu",
                          media: "Tư liệu",
                        } as Record<string, string>
                      )[p.split("/").pop() || ""] || t
                    : t}
                  {pendingBadge(p)}
                  {p.endsWith("/cart") &&
                    cartBadge.id === id &&
                    cartBadge.count > 0 && (
                      <b
                        className="pending-count"
                        aria-label={`${cartBadge.count} mục tiêu`}
                      >
                        {cartBadge.count}
                      </b>
                    )}
                </NavLink>
              ))}
          </nav>
        </>
      }
    </div>
  );
}
