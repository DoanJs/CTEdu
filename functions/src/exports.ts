import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GoogleAuth } from "google-auth-library";
import * as logger from "firebase-functions/logger";
import { requirePublishedParent } from "./parent";
import { requirePermission } from "./security/access";
const googleAuth = new GoogleAuth();
const converter = defineSecret("GOTENBERG_URL");
const levels: Record<string, string> = {
  independent: "Trẻ độc lập thực hiện",
  gesture_verbal: "Hỗ trợ bằng cử chỉ kèm lời nói",
  physical: "Hỗ trợ thể chất",
  verbal_prompt: "Hỗ trợ gợi nhắc bằng lời",
};
const outcomes: Record<string, string> = {
  achieved: "Đạt mục tiêu",
  progress: "Có tiến bộ",
  support: "Cần tiếp tục hỗ trợ",
  unassessed: "Chưa đánh giá",
};
export const exportApprovedDocument = onCall(
  {
    region: "asia-southeast1",
    timeoutSeconds: 120,
    memory: "512MiB",
    secrets: [converter],
  },
  async (r) => {
    if (!r.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập");
    const uid = r.auth.uid,
      { kind, id, version, format } = r.data ?? {};
    if (
      (kind !== "plans" && kind !== "reports") ||
      (format !== "docx" && format !== "pdf") ||
      typeof id !== "string" ||
      !id ||
      id.includes("/") ||
      id.length > 500 ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      throw new HttpsError("invalid-argument", "Yêu cầu không hợp lệ");
    const db = getFirestore(),
      ref = db.collection(kind).doc(id),
      parent = await ref.get();
    if (!parent.exists)
      throw new HttpsError("not-found", "Không tìm thấy tài liệu");
    const childId = parent.get("childId");
    if (r.data?.parentPortal === true) {
      if (format !== "pdf")
        throw new HttpsError("permission-denied", "Chỉ hỗ trợ PDF");
      await requirePublishedParent(uid, childId);
      if (parent.get("publishedVersion") !== version)
        throw new HttpsError("permission-denied", "Phiên bản chưa công bố");
    } else
      await requirePermission(
        uid,
        kind === "plans" ? "plans.update" : "reports.update",
        childId,
      );
    await requirePermission(
      uid,
      kind === "plans"
        ? format === "pdf"
          ? "plans.exportPdf"
          : "plans.exportWord"
        : format === "pdf"
          ? "reports.exportPdf"
          : "reports.exportWord",
      childId,
    );
    const vr = ref.collection("versions").doc(String(version)),
      snap = await vr.get(),
      rows = (await vr.collection("items").get()).docs;
    if (
      !snap.exists ||
      snap.get("version") !== version ||
      !rows.length ||
      rows.length !== snap.get("itemCount") ||
      rows.length > 200
    )
      throw new HttpsError(
        "failed-precondition",
        "Phiên bản đã duyệt không đầy đủ",
      );
    const child = await db.collection("children").doc(childId).get();
    if (!child.exists) throw new HttpsError("not-found", "Không tìm thấy trẻ");
    const report = kind === "reports";
    const month = String(parent.get("month") ?? "");
    const match = /^(\d{4})-(\d{2})$/.exec(month);
    const title = `${match ? `${match[2]}/${match[1]}` : month} – V${version}`;
    const authorId = parent.get("createdBy");
    const author =
      typeof authorId === "string" && authorId && !authorId.includes("/")
        ? await db.collection("users").doc(authorId).get()
        : null;
    const teacher =
      author?.get("fullName") ||
      author?.get("displayName") ||
      parent.get("createdByName") ||
      "Chưa cập nhật";
    const data = {
      title,
      child: child.get("name") ?? "—",
      teacher,
      summary: snap.get("summary") ?? "",
      hasSummary: !!String(snap.get("summary") ?? "").trim(),
      rows: rows
        .sort(
          (a, b) =>
            (a.get("order") ?? 0) - (b.get("order") ?? 0) ||
            a.id.localeCompare(b.id),
        )
        .map((row) => {
          const x = row.data();
          return {
            field: x.fieldName ?? "",
            target: x.content ?? "",
            intervention:
              levels[x.supportLevel] ??
              "Chưa xác định",
            content: x.strategy ?? "",
            total: x.note ?? "",
          };
        }),
    };
    let bytes: Buffer;
    try {
      const template = readFileSync(
        join(
          __dirname,
          "..",
          "templates",
          report ? "template_BC.docx" : "template_KH.docx",
        ),
      );
      const doc = new Docxtemplater(new PizZip(template), {
        paragraphLoop: true,
        linebreaks: true,
        nullGetter: () => "",
      });
      doc.render(data);
      bytes = doc
        .getZip()
        .generate({ type: "nodebuffer", compression: "DEFLATE" });
    } catch (e: unknown) {
  const err = e as {
    name?: string;
    message?: string;
    code?: string;
    path?: string;
    stack?: string;
    properties?: unknown;
  };

  console.error("WORD_RENDER_ERROR", JSON.stringify({
    name: err?.name,
    message: err?.message ?? String(e),
    code: err?.code,
    path: err?.path,
    stack: err?.stack,
    properties: err?.properties
  }));

  throw new HttpsError(
    "internal",
    "Không thể tạo tài liệu Word. Kiểm tra mẫu tài liệu."
  );
}
    if (format === "pdf") {
      const url = converter.value().trim().replace(/\/+$/, "");
      if (!url.startsWith("https://"))
        throw new HttpsError(
          "failed-precondition",
          "Cần cấu hình Gotenberg HTTPS",
        );
      const form = new FormData();
      form.append(
        "files",
        new Blob([new Uint8Array(bytes)], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }),
        "document.docx",
      );
      try {
        const audience = new URL(url).origin;
        const authClient = await googleAuth.getIdTokenClient(audience);
        const token = await authClient.idTokenProvider.fetchIdToken(audience);
        const res = await fetch(`${url}/forms/libreoffice/convert`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          signal: AbortSignal.timeout(90000),
          redirect: "error",
        });
        if (!res.ok) throw Error(`Gotenberg HTTP ${res.status}`);
        bytes = Buffer.from(await res.arrayBuffer());
        if (bytes.subarray(0, 5).toString() !== "%PDF-")
          throw Error("invalid pdf");
      } catch (e) {
        logger.error("PDF conversion failed", {
          message: e instanceof Error ? e.message : String(e),
        });
        throw new HttpsError(
          "unavailable",
          "Không thể chuyển đổi PDF. Kiểm tra dịch vụ Gotenberg.",
        );
      }
    }
    if (bytes.length > 6 * 1024 * 1024)
      throw new HttpsError("resource-exhausted", "Tài liệu quá lớn");
    if (r.data?.parentPortal === true) {
      await requirePublishedParent(uid, childId);
      if ((await ref.get()).get("publishedVersion") !== version)
        throw new HttpsError("permission-denied", "Công bố đã thay đổi");
    }
    await db
      .collection("auditLogs")
      .add({
        action: `${kind}.export.${format}`,
        entityId: id,
        childId,
        version,
        actorId: uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    return {
      base64: bytes.toString("base64"),
      filename: `${child.get("name")}-${report ? "Bao-cao" : "Ke-hoach"}-${parent.get("month")}-V${version}.${format}`,
      mime:
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  },
);
