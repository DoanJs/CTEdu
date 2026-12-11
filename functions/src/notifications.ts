import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { activeUser, requirePermission } from "./security/access";
import type { Permission } from "./security/permissions";
const region = "asia-southeast1";
const db = () => getFirestore();
async function members(childId: string, role: string) {
  return (
    await db()
      .collection("childMemberships")
      .where("childId", "==", childId)
      .get()
  ).docs
    .filter(
      (d) => d.get("status") === "active" && d.get("relationship") === role,
    )
    .map((d) => String(d.get("userId")));
}
async function admins(permission: string) {
  return (
    await db()
      .collection("users")
      .where("globalPermissions", "array-contains", permission)
      .get()
  ).docs
    .filter((d) => d.get("status") === "active")
    .map((d) => d.id);
}
async function allowed(uid: string, p: Permission, childId: string) {
  try {
    await requirePermission(uid, p, childId);
    return true;
  } catch (e) {
    if (e instanceof HttpsError && e.code === "permission-denied") return false;
    throw e;
  }
}
async function emit(
  eventId: string,
  recipients: string[],
  actor: string,
  type: string,
  title: string,
  kind: string,
  entityId: string,
  childId: string,
  at: string,
) {
  const key = createHash("sha256")
    .update(eventId + ":" + type)
    .digest("hex");
  await Promise.all(
    [...new Set(recipients)]
      .filter((uid) => uid && uid !== actor)
      .map(async (uid) => {
        const user = await db().doc(`users/${uid}`).get();
        if (user.get("status") !== "active") return;
        // Generic text avoids retaining child names or clinical information after access is revoked.
        const ref = user.ref.collection("notifications").doc(key);
        try {
          await ref.create({
            type,
            title,
            kind,
            entityId,
            childId,
            createdAt: new Date(at),
            readAt: null,
          });
        } catch (e) {
          if ((e as { code?: number }).code !== 6) throw e;
        }
      }),
  );
}
function professional(kind: "plans" | "reports") {
  return onDocumentWritten(
    { document: `${kind}/{id}`, region, retry: true },
    async (e) => {
      const a = e.data?.before.data(),
        b = e.data?.after.data();
      if (!a || !b) return;
      const childId = String(b.childId),
        actor = String(b.updatedBy ?? ""),
        label = kind === "plans" ? "Kế hoạch" : "Báo cáo";
      const send = (ids: string[], type: string, title: string) =>
        emit(e.id, ids, actor, type, title, kind, e.params.id, childId, e.time);
      if (a.status !== b.status) {
        if (
          b.status === "pending" ||
          (a.status === "pending" && b.status === "draft")
        )
          await send(
            await admins(`${kind}.approve`),
            b.status === "pending" ? "submitted" : "withdrawn",
            `${label} ${b.status === "pending" ? "cần phê duyệt" : "đã thu hồi yêu cầu duyệt"}`,
          );
        if (["approved", "revision_required"].includes(b.status)) {
          const ids = [String(b.createdBy ?? ""), String(b.submittedBy ?? "")];
          await send(
            (
              await Promise.all(
                ids
                  .filter(Boolean)
                  .map(async (uid) =>
                    (await allowed(uid, `${kind}.update`, childId)) ? uid : "",
                  ),
              )
            ).filter(Boolean),
            b.status === "approved" ? "approved" : "revision",
            `${label} ${b.status === "approved" ? "đã được duyệt" : "cần chỉnh sửa"}`,
          );
        }
      }
      if (b.publishedVersion && a.publishedVersion !== b.publishedVersion)
        await send(
          await members(childId, "parent"),
          "published",
          `${label} mới được công bố`,
        );
    },
  );
}
export const notifyPlan = professional("plans");
export const notifyReport = professional("reports");
export const notifySubstitute = onDocumentWritten(
  { document: "substituteRequests/{id}", region, retry: true },
  async (e) => {
    const a = e.data?.before.data(),
      b = e.data?.after.data();
    if (!b) return;
    const last = b.events?.[b.events.length - 1];
    const action = last?.action ?? (!a ? "create" : "");
    if (a && a.revision === b.revision) return;
    const labels: Record<string, string> = {
      create: "Yêu cầu dạy thay mới",
      accept: "Ca dạy thay đã được nhận",
      reject: "Ca dạy thay bị từ chối",
      cancel: "Yêu cầu dạy thay đã hủy",
      complete: "Ca dạy thay đã hoàn thành",
      correct: "Kết quả dạy thay đã điều chỉnh",
      void: "Kết quả dạy thay đã hủy",
    };
    if (!labels[action]) return;
    const ids =
      action === "create"
        ? [b.toTeacherId]
        : [b.fromTeacherId, b.toTeacherId, a?.toTeacherId];
    if (action === "complete") ids.push(...(await admins("attendance.write")));
    await emit(
      e.id,
      ids.filter(Boolean),
      last?.actorId ?? b.fromTeacherId,
      `sub.${action}`,
      labels[action],
      "substitutes",
      e.params.id,
      String(b.childId),
      e.time,
    );
  },
);
export const notifyMedia = onDocumentWritten(
  { document: "children/{childId}/media/{id}", region, retry: true },
  async (e) => {
    const a = e.data?.before.data(),
      b = e.data?.after.data();
    if (
      !b ||
      b.status !== "ready" ||
      b.visibility !== "shared" ||
      (a?.status === "ready" && a.visibility === "shared")
    )
      return;
    await emit(
      e.id,
      await members(e.params.childId, "parent"),
      "",
      "media",
      "Tư liệu mới được chia sẻ",
      "media",
      e.params.id,
      e.params.childId,
      e.time,
    );
  },
);
export const notifyMembership = onDocumentWritten(
  { document: "childMemberships/{id}", region, retry: true },
  async (e) => {
    const a = e.data?.before.data(),
      b = e.data?.after.data();
    if (!b || a?.status === b.status) return;
    const enabled = b.status === "active";
    if (!enabled && a?.status !== "active") return;
    await emit(
      e.id,
      [b.userId],
      b.updatedBy,
      enabled ? "assigned" : "revoked",
      enabled
        ? b.relationship === "parent"
          ? "Hồ sơ trẻ đã được liên kết"
          : "Bạn có phân công mới"
        : "Quyền liên kết hồ sơ đã được thu hồi",
      "children",
      b.childId,
      b.childId,
      e.time,
    );
  },
);
export const resolveNotification = onCall({ region }, async (r) => {
  if (!r.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập");
  const uid = r.auth.uid,
    u = await activeUser(uid),
    id = r.data?.id;
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id))
    throw new HttpsError("invalid-argument", "Thông báo không hợp lệ");
  const n = (await db().doc(`users/${uid}/notifications/${id}`).get()).data();
  if (!n) throw new HttpsError("not-found", "Thông báo không tồn tại");
  const { kind, childId, entityId } = n;
  const parent =
    u.roleIds?.includes("parent") &&
    !u.roleIds?.includes("teacher") &&
    !u.globalPermissions?.includes("users.manage");
  const unavailable = () => {
    throw new HttpsError(
      "failed-precondition",
      "Nội dung không còn khả dụng hoặc bạn không còn quyền xem.",
    );
  };
  if (kind === "staffAttendance") {
    if (entityId !== uid || !u.roleIds?.some((role: string) => ["teacher", "admin"].includes(role))) return unavailable();
    return { kind, childId, entityId };
  }
  if (kind === "staffAttendanceAdmin") {
    if (!u.globalPermissions?.includes("users.manage")) return unavailable();
    return { kind, childId, entityId };
  }
  if (kind === "substitutes") {
    const s = (await db().doc(`substituteRequests/${entityId}`).get()).data();
    if (
      !s ||
      parent ||
      (!u.globalPermissions?.includes("attendance.read") &&
        (!u.roleIds?.includes("teacher") ||
          ![s.fromTeacherId, s.toTeacherId].includes(uid)))
    )
      return unavailable();
    return { kind, childId, entityId };
  }
  if (!(await allowed(uid, "children.read", childId))) return unavailable();
  if (parent) {
    const m = (
      await db().doc(`childMemberships/${childId}:${uid}`).get()
    ).data();
    if (m?.status !== "active" || m.relationship !== "parent")
      return unavailable();
  }
  if (kind === 'plans' || kind === 'reports') {
  const d = (
    await db().doc(`${kind}/${entityId}`).get()
  ).data();

  if (!d || d.childId !== childId) {
    return unavailable();
  }

  const updatePermission: Permission =
    kind === 'plans' ? 'plans.update' : 'reports.update';

  const readPermission: Permission =
    kind === 'plans' ? 'plans.read' : 'reports.read';

  if (parent) {
    if (!d.publishedVersion) {
      return unavailable();
    }
  } else {
    if (
      !(await allowed(uid, updatePermission, childId)) ||
      !(await allowed(uid, readPermission, childId))
    ) {
      return unavailable();
    }
  }
}
   else if (kind === "media") {
    const d = (
      await db().doc(`children/${childId}/media/${entityId}`).get()
    ).data();
    if (
      !d ||
      d.status !== "ready" ||
      (parent
        ? d.visibility !== "shared"
        : !(await allowed(uid, "plans.update", childId)))
    )
      return unavailable();
  } else if (kind !== "children") return unavailable();
  return { kind, childId, entityId };
});
export const readNotifications = onCall({ region }, async (r) => {
  if (!r.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập");
  const uid = r.auth.uid;
  await activeUser(uid);
  const col = db().collection(`users/${uid}/notifications`);
  const id = r.data?.id;
  if (r.data?.all === true) {
    const cutoff = new Date();
    while (true) {
      const rows = await col.where("readAt", "==", null).limit(400).get();
      const eligible = rows.docs.filter(
        (d) => d.get("createdAt")?.toMillis() <= cutoff.getTime(),
      );
      if (!eligible.length) break;
      const batch = db().batch();
      eligible.forEach((d) =>
        batch.update(d.ref, { readAt: FieldValue.serverTimestamp() }),
      );
      await batch.commit();
      if (rows.size < 400) break;
    }
    return { ok: true };
  }
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id))
    throw new HttpsError("invalid-argument", "Thông báo không hợp lệ");
  await db().runTransaction(async (t) => {
    const ref = col.doc(id),
      s = await t.get(ref);
    if (s.exists && !s.get("readAt"))
      t.update(ref, { readAt: FieldValue.serverTimestamp() });
  });
  return { ok: true };
});
