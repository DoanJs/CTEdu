import {
  BankModal,
  BankHeader,
  BankFooter,
  FieldIconPicker,
} from "./BankModal";
import { Shapes, Save, X as XIcon } from "lucide-react";
import {
  beginOperation,
  toast,
  operationError,
} from "../../shared/components/OperationFeedback";
import {
  Search,
  Layers,
  Target,
  Lightbulb,
  ListChecks,
  ShoppingBasket,
} from "lucide-react";
import "../workspace.css";
import "./bank-mobile.css";
import "./domain-icons.css";
import { domainArtUrl, resolveDomainArt } from "./domainArt";
import { DomainProgress } from "./DomainProgress";
import { AppIcon } from "../../shared/components/AppIcon";
import { Contributions } from "./Contributions";
import { useEffect, useState, type FormEvent } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../../app/firebase";
import { useAuth } from "../auth/AuthProvider";
type Field = {
  id: string;
  name: string;
  icon: string;
  order: number;
  status: string;
};
type Target = {
  id: string;
  fieldId: string;
  level: number;
  content: string;
  strategy: string;
  status: string;
};
type Edit = {
  kind: "fields" | "targets";
  id?: string;
  name: string;
  icon: string;
  order: number;
  fieldId: string;
  level: number;
  content: string;
  strategy: string;
  status: string;
};
const colors = [
  "#ffe4ed",
  "#f9e5f5",
  "#fff3cc",
  "#eee5ff",
  "#e6f5d8",
  "#ffe8d9",
  "#dff3ff",
];
const blank: Edit = {
  kind: "fields",
  name: "",
  icon: "ct-art-9",
  order: 1,
  fieldId: "",
  level: 1,
  content: "",
  strategy: "",
  status: "active",
};
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
export function TargetBank({ childId }: { childId: string }) {
  const { profile } = useAuth();
  const perms = profile?.globalPermissions || [],
    all = perms.includes("targets.read"),
    create = perms.includes("targets.create"),
    update = perms.includes("targets.update"),
    archive = perms.includes("targets.archive");
  const [notice, Notice] = useState("");
  const [fields, F] = useState<Field[]>([]),
    [targets, T] = useState<Target[]>([]),
    [field, S] = useState(""),
    [q, Q] = useState(""),
    [level, L] = useState("all"),
    [arch, A] = useState(false),
    [edit, E] = useState<Edit | null>(null),
    [busy, B] = useState(false),
    [error, Err] = useState(""),
    [loaded, Loaded] = useState([false, false]),
    [selected, Select] = useState<string[]>([]),
    [expanded, X] = useState<string[]>([]);
  useEffect(() => {
    F([]);
    T([]);
    Loaded([false, false]);
    Err("");
    const source = (name: string) =>
      all
        ? collection(db, name)
        : query(collection(db, name), where("status", "==", "active"));
    const fail = (e: Error) => Err(e.message);
    const a = onSnapshot(
      source("fields"),
      (s) => {
        F(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Field));
        Loaded((v) => [true, v[1]]);
      },
      fail,
    );
    const b = onSnapshot(
      source("targets"),
      (s) => {
        T(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Target));
        Loaded((v) => [v[0], true]);
      },
      fail,
    );
    return () => {
      a();
      b();
    };
  }, [all]);
  const visible = fields
    .filter((f) => arch || f.status === "active")
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "vi"));
  const current = visible.find((f) => f.id === field) || visible[0];
  const rows = targets
    .filter(
      (t) =>
        t.fieldId === current?.id &&
        (arch || t.status === "active") &&
        (level === "all" || String(t.level) === level) &&
        normalize(t.content + " " + t.strategy).includes(normalize(q)),
    )
    .sort(
      (a, b) => a.level - b.level || a.content.localeCompare(b.content, "vi"),
    );
  const levels = [
    ...new Set(
      targets.filter((t) => t.fieldId === current?.id).map((t) => t.level),
    ),
  ].sort((a, b) => a - b);
  const chosen = rows.filter((t) => selected.includes(t.id));
  async function run(name: string, data: unknown) {
    B(true);
    Err("");
    const finish = beginOperation("Đang xử lý mục tiêu...");
    try {
      await httpsCallable(functions, name)(data);
      E(null);
      toast("success", "Đã xử lý mục tiêu.");
    } catch (e) {
      operationError(e);
      Err(e instanceof Error ? e.message : String(e));
    } finally {
      finish();
      B(false);
    }
  }
  async function add() {
    B(true);
    Err("");
    const finish = beginOperation("Đang xử lý mục tiêu...");
    try {
      const result = await httpsCallable<unknown, { changed: number }>(
        functions,
        "mutateCart",
      )({ childId, action: "add", targetIds: chosen.map((t) => t.id) });
      Select([]);
      Notice(`Đã thêm ${result.data.changed} mục tiêu mới vào giỏ.`);
      toast("success", "Đã xử lý mục tiêu.");
    } catch (e) {
      operationError(e);
      Err(e instanceof Error ? e.message : String(e));
    } finally {
      finish();
      B(false);
    }
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (edit) void run("saveBankEntry", edit);
  }
  return (
    <section className="hh-workspace hh-bank-workspace">
      <div className="toolbar hh-work-head">
        <h2>
          <AppIcon symbol="◎" /> Ngân hàng mục tiêu
        </h2>
        <label className="hh-work-search">
          <Search size={17} />
          <input
            aria-label="Tìm mục tiêu"
            className="search"
            placeholder="Tìm mục tiêu..."
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <select
          aria-label="Lọc Level"
          value={level}
          onChange={(e) => L(e.target.value)}
        >
          <option value="all">Tất cả Level</option>
          {levels.map((l) => (
            <option key={l} value={l}>
              Level {l}
            </option>
          ))}
        </select>
      </div>
      <div className="toolbar">
        <Contributions fields={fields} />
        {create && (
          <>
            <button
              className="yellow"
              disabled={busy}
              onClick={() => void run("seedTargetFields", {})}
            >
              Khởi tạo 9 lĩnh vực
            </button>
            <button onClick={() => E({ ...blank })}>
              <AppIcon symbol="＋" /> Lĩnh vực
            </button>
            <button
              className="primary"
              disabled={!current || current.status !== "active"}
              onClick={() =>
                E({ ...blank, kind: "targets", fieldId: current!.id })
              }
            >
              <AppIcon symbol="＋" /> Mục tiêu
            </button>
          </>
        )}
        {all && (
          <label>
            <input
              type="checkbox"
              checked={arch}
              onChange={(e) => A(e.target.checked)}
            />{" "}
            Hiện lưu trữ
          </label>
        )}
        {update && current && (
          <button onClick={() => E({ ...blank, ...current, kind: "fields" })}>
            Sửa lĩnh vực
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!loaded.every(Boolean) && <p>Đang tải ngân hàng...</p>}
      <div className="domains">
        {visible.map((f, i) => (
          <button
            key={f.id}
            style={{ background: colors[i % colors.length] }}
            aria-pressed={current?.id === f.id}
            className={"domain " + (current?.id === f.id ? "active" : "")}
            onClick={() => {
              S(f.id);
              L("all");
              Select([]);
            }}
          >
            <span className="ct-domain-art">
              <img src={domainArtUrl(resolveDomainArt(f.icon, f.id))} alt="" width={384} height={384} />
            </span>
            <b>
              {f.name}
              {f.status === "archived" ? " (Lưu trữ)" : ""}
            </b>
            <small>
              {
                targets.filter(
                  (t) => t.fieldId === f.id && t.status === "active",
                ).length
              }{" "}
              mục tiêu
            </small>
            <DomainProgress total={targets.filter(t => t.fieldId === f.id && t.status === "active").length} achieved={null} />
          </button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="hh-bank-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  checked={!!rows.length && chosen.length === rows.length}
                  onChange={(e) =>
                    Select(e.target.checked ? rows.map((t) => t.id) : [])
                  }
                />
              </th>
              <th>STT</th>
              <th>
                <Layers size={15} /> Level
              </th>
              <th>
                <Target size={15} /> Mục tiêu
              </th>
              <th className="strategy">
                <Lightbulb size={15} /> Phương pháp / Chiến lược
              </th>
              {update && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => (
              <tr
                key={t.id}
                className={"ct-selectable-row " + (selected.includes(t.id) ? "hh-selected" : "")}
                onClick={(e) => {
                  if ((e.target as Element).closest("button,input,a,select,textarea,label,[role=button]")) return;
                  if (window.getSelection()?.toString()) return;
                  Select(v => v.includes(t.id) ? v.filter(x => x !== t.id) : [...v, t.id]);
                }}
              >
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Chọn mục tiêu ${i + 1}`}
                    checked={selected.includes(t.id)}
                    onChange={(e) =>
                      Select((v) =>
                        e.target.checked
                          ? [...v, t.id]
                          : v.filter((x) => x !== t.id),
                      )
                    }
                  />
                </td>
                <td>{i + 1}</td>
                <td>
                  <span className="level">L{t.level}</span>
                </td>
                <td>
                  <span className="hh-bank-goal-label">
                    <Target size={14} /> Mục tiêu
                  </span>
                  {t.content}
                  {t.status === "archived" && " (Lưu trữ)"}
                  <button
                    className="mobile-detail"
                    onClick={() =>
                      X((v) =>
                        v.includes(t.id)
                          ? v.filter((x) => x !== t.id)
                          : [...v, t.id],
                      )
                    }
                  >
                    Chi tiết <AppIcon symbol="›" />
                  </button>
                  {expanded.includes(t.id) && (
                    <p className="mobile-strategy">{t.strategy}</p>
                  )}
                </td>
                <td className="strategy">{t.strategy}</td>
                {update && (
                  <td>
                    <button
                      onClick={() => E({ ...blank, ...t, kind: "targets" })}
                    >
                      <AppIcon symbol="✎" /> Sửa
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {loaded.every(Boolean) && !rows.length && (
          <p className="empty">Chưa có mục tiêu phù hợp.</p>
        )}
      </div>
      <div className="actionbar">
        <b>
          <ListChecks size={19} /> Đã chọn: {chosen.length} mục tiêu
        </b>
        <button
          className="primary"
          disabled={
            busy ||
            !chosen.length ||
            chosen.length > 50 ||
            current?.status !== "active" ||
            chosen.some((t) => t.status !== "active")
          }
          onClick={() => void add()}
        >
          <ShoppingBasket size={17} /> Thêm vào giỏ
        </button>
        <span role="status">{notice}</span>
      </div>
      {edit && (
        <BankModal onClose={() => E(null)} busy={busy}>
          <form className="hh-bank-form" onSubmit={save}>
            <BankHeader
              icon={edit.kind === "fields" ? Shapes : Target}
              title={`${edit.id ? "Chỉnh sửa" : "Thêm mới"} ${edit.kind === "fields" ? "lĩnh vực" : "mục tiêu"}`}
              subtitle="Ngân hàng mục tiêu can thiệp"
              onClose={() => E(null)}
              busy={busy}
            />
            <div className="hh-bank-body">
              {edit.kind === "fields" ? (
                <>
                  <div className="hh-bank-pair">
                    <label>
                      Tên lĩnh vực
                      <input
                        required
                        value={edit.name}
                        onChange={(e) => E({ ...edit, name: e.target.value })}
                      />
                    </label>
                    <label>
                      Thứ tự
                      <input
                        type="number"
                        min="0"
                        max="9999"
                        value={edit.order}
                        onChange={(e) =>
                          E({ ...edit, order: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                  <FieldIconPicker
                    value={edit.icon}
                    fieldId={edit.id}
                    name={edit.name}
                    onChange={(icon) => E({ ...edit, icon })}
                  />
                </>
              ) : (
                <>
                  <div className="hh-bank-pair">
                    <label>
                      Lĩnh vực
                      <select
                        value={edit.fieldId}
                        onChange={(e) =>
                          E({ ...edit, fieldId: e.target.value })
                        }
                      >
                        {fields
                          .filter(
                            (f) =>
                              f.status === "active" || f.id === edit.fieldId,
                          )
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Level
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={edit.level}
                        onChange={(e) =>
                          E({ ...edit, level: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    <span>
                      <Target size={16} /> Nội dung mục tiêu *
                    </span>
                    <textarea
                      required
                      maxLength={4000}
                      value={edit.content}
                      onChange={(e) => E({ ...edit, content: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>
                      <Lightbulb size={16} /> Phương pháp / Chiến lược
                    </span>
                    <textarea
                      maxLength={8000}
                      value={edit.strategy}
                      onChange={(e) => E({ ...edit, strategy: e.target.value })}
                    />
                  </label>
                </>
              )}
              {edit.id && archive && (
                <label>
                  Trạng thái
                  <select
                    value={edit.status}
                    onChange={(e) => E({ ...edit, status: e.target.value })}
                  >
                    <option value="active">Hoạt động</option>
                    <option value="archived">Lưu trữ</option>
                  </select>
                </label>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
            <BankFooter>
              <button type="button" disabled={busy} onClick={() => E(null)}>
                <XIcon size={16} /> Hủy
              </button>
              <button className="primary" disabled={busy}>
                <Save size={16} /> {busy ? "Đang lưu..." : "Lưu"}
              </button>
            </BankFooter>
          </form>
        </BankModal>
      )}
    </section>
  );
}
