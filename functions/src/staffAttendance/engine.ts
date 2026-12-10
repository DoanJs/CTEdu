import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { createHash, randomUUID } from "node:crypto";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import {
  ai,
  aiUrl,
  media,
  base,
  rpID,
  origin,
  fail,
  id,
  jpeg,
  storage,
} from "./config";
const db = () => getFirestore(),
  stamp = () => FieldValue.serverTimestamp();
// Server-side kill switch. Keep false until end-to-end acceptance.
const attendanceEnabled = false;
function requireEnabled() {
  if (!attendanceEnabled)
    throw new HttpsError(
      "failed-precondition",
      "Chấm công thực tế chưa được kích hoạt.",
    );
}

const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
function uidOf(r: any): string {
  if (!r.auth?.uid) throw new HttpsError("unauthenticated", "Cần đăng nhập");
  return r.auth.uid;
}
async function staff(uid: string, admin = false) {
  const u = (await db().doc(`users/${uid}`).get()).data();
  if (
    u?.status !== "active" ||
    !u.roleIds?.some((x: string) => ["teacher", "admin"].includes(x)) ||
    (admin && !u.globalPermissions?.includes("users.manage"))
  )
    throw new HttpsError("permission-denied", "Không có quyền");
  return u;
}
const cred = (uid: string) => db().doc(`staffAttendanceCredentials/${uid}`);
const session = (key: string) => db().doc(`staffAttendanceSessions/${id(key)}`);
const face = (uid: string) => db().doc(`staffFaceReferences/${uid}`);
function now() {
  const t = new Date(Date.now() + 25200000);
  return {
    day: t.toISOString().slice(0, 10),
    weekday: t.getUTCDay() || 7,
    minute: t.getUTCHours() * 60 + t.getUTCMinutes(),
  };
}
async function schedule(uid: string) {
  const a = (await db().doc(`staffAttendanceAssignments/${uid}`).get()).data();
  if (!a?.enabled) return fail("Chưa được phân công chấm công");
  const n = now();
  const q = await db()
    .collection(`staffAttendancePolicies/${id(a.policyId)}/versions`)
    .where("effectiveFrom", "<=", n.day)
    .orderBy("effectiveFrom", "desc")
    .get();
  const p = q.docs
    .map((x) => x.data())
    .sort(
      (a, b) =>
        b.effectiveFrom.localeCompare(a.effectiveFrom) || b.version - a.version,
    )[0];
  if (!p) return fail("Chưa có lịch hiệu lực");
  return {
    n,
    p,
    policyId: a.policyId,
    shifts: p.shifts.filter((s: any) => s.weekday === n.weekday),
  };
}
async function gps(siteId: string, g: any) {
  const s = (
    await db()
      .doc(`staffAttendanceSites/${id(siteId)}`)
      .get()
  ).data();
  if (!s?.active) return fail("Cơ sở chưa hoạt động");
  if (
    !g ||
    ![g.lat, g.lng, g.accuracy].every(Number.isFinite) ||
    Math.abs(g.lat) > 90 ||
    Math.abs(g.lng) > 180 ||
    g.accuracy < 0 ||
    g.accuracy > s.maxAccuracyMeters
  )
    return fail("GPS chưa đủ chính xác");
  const rad = Math.PI / 180,
    a =
      Math.sin(((g.lat - s.latitude) * rad) / 2) ** 2 +
      Math.cos(g.lat * rad) *
        Math.cos(s.latitude * rad) *
        Math.sin(((g.lng - s.longitude) * rad) / 2) ** 2;
  const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  if (distance > s.radiusMeters) return fail("Bạn đang ngoài bán kính cơ sở");
  return { lat: g.lat, lng: g.lng, accuracy: g.accuracy, distance };
}
export const validateStaffFace = onCall(
  { ...base, secrets: [aiUrl, media] },
  async (r) => {
    const actor = uidOf(r);
    await staff(actor, true);
    const uid = id(r.data.staffId);
    await staff(uid);
    const root = face(uid),
      f = await root.get(),
      v = f.get("latestVersion");
    if (!Number.isInteger(v) || v < 1) return fail("Chưa có ảnh đăng ký");
    const ref = root.collection("versions").doc(`v${v}`),
      snap = await ref.get();
    const { s3, bucket } = storage();
    const obj = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: snap.get("objectKey") }),
    );
    if (!obj.Body) return fail("Không tìm thấy ảnh");
    const b = Buffer.from(await obj.Body.transformToByteArray());
    if (hash(b) !== snap.get("sha256")) return fail("Ảnh không toàn vẹn");
    const result = await ai("/enroll", { imageBase64: b.toString("base64") });
    if (
      result.modelVersion !== "sface-2021dec" ||
      !Array.isArray(result.embedding) ||
      result.embedding.length !== 128 ||
      !result.embedding.every(Number.isFinite)
    )
      return fail("Embedding không hợp lệ");
    await db().runTransaction(async (tx) => {
      const [current, adminUser] = await Promise.all([
        tx.get(root),
        tx.get(db().doc(`users/${actor}`)),
      ]);
      if (
        adminUser.get("status") !== "active" ||
        !adminUser.get("globalPermissions")?.includes("users.manage")
      )
        return fail("Quyền quản trị đã thay đổi");
      if (current.get("latestVersion") !== v) return fail("Ảnh đã thay đổi");
      tx.set(root.collection("embeddings").doc(`v${v}`), {
        embedding: result.embedding,
        modelVersion: result.modelVersion,
      });
      tx.update(root, { status: "validated", validatedVersion: v });
      tx.create(db().collection("staffAttendanceConfigAudit").doc(), {
        actorId: actor,
        staffId: uid,
        action: "face.validate",
        version: v,
        createdAt: stamp(),
      });
    });
    return { version: v, status: "validated" };
  },
);
export const manageStaffPasskey = onCall(base, async (r) => {
  const uid = uidOf(r),
    d = r.data ?? {};
  await staff(uid);
  const target = d.staffId ? id(d.staffId) : uid;
  if (target !== uid || ["approve", "revoke"].includes(d.action))
    await staff(uid, true);
  await staff(target);
  const ref = cred(target);
  if (d.action === "status") {
    const s = await ref.get();
    return { status: s.get("status") ?? "missing" };
  }
  if (d.action === "approve" || d.action === "revoke") {
    await db().runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (
        !s.exists ||
        (d.action === "approve" && s.get("status") !== "pending")
      )
        return fail("Thiết bị không hợp lệ");
      tx.update(ref, {
        status: d.action === "approve" ? "approved" : "revoked",
        updatedAt: stamp(),
        updatedBy: uid,
      });
      tx.create(db().collection("staffAttendanceConfigAudit").doc(), {
        actorId: uid,
        staffId: target,
        action: `passkey.${d.action}`,
        createdAt: stamp(),
      });
    });
    return { ok: true };
  }
  if (target !== uid) return fail("Chỉ đăng ký cho chính mình");
  await schedule(uid);
  if (d.action === "start") {
    const old = await ref.get();
    if (old.exists && old.get("status") !== "revoked")
      return fail("Đã có thiết bị đăng ký. Liên hệ quản trị viên.");
    const options = await generateRegistrationOptions({
      rpName: "CTEdu",
      rpID,
      userName: uid,
      userID: new TextEncoder().encode(uid),
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "required",
        authenticatorAttachment: "platform",
      },
    });
    const key = randomUUID();
    await session(key).create({
      uid,
      kind: "register",
      status: "pending",
      challenge: options.challenge,
      expiresAt: Date.now() + 90000,
    });
    return { sessionId: key, options };
  }
  if (d.action === "finish") {
    const sref = session(d.sessionId),
      s = await sref.get();
    if (
      s.get("uid") !== uid ||
      s.get("kind") !== "register" ||
      s.get("status") !== "pending" ||
      s.get("expiresAt") < Date.now()
    )
      return fail("Phiên đăng ký hết hạn");
    const result = await verifyRegistrationResponse({
      response: d.response,
      expectedChallenge: s.get("challenge"),
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
    if (!result.verified || !result.registrationInfo)
      return fail("Passkey không hợp lệ");
    const c = result.registrationInfo.credential;
    await db().runTransaction(async (tx) => {
      const [fresh, old] = await Promise.all([tx.get(sref), tx.get(ref)]);
      if (
        fresh.get("status") !== "pending" ||
        fresh.get("expiresAt") < Date.now() ||
        (old.exists && old.get("status") !== "revoked")
      )
        return fail("Đã có credential hoặc phiên hết hạn");
      tx.set(ref, {
        id: c.id,
        publicKey: Buffer.from(c.publicKey).toString("base64"),
        counter: c.counter,
        status: "pending",
        deviceType: result.registrationInfo.credentialDeviceType,
        backedUp: result.registrationInfo.credentialBackedUp,
        createdAt: stamp(),
      });
      tx.update(sref, { status: "completed" });
    });
    return { status: "pending" };
  }
  return fail("Thao tác không hợp lệ");
});
export const startStaffAttendance = onCall(base, async (r) => {
  const uid = uidOf(r),
    d = r.data ?? {};
  await staff(uid);
  if (d.action === "overview") {
    const c = await cred(uid).get(),
      f = await face(uid).get();
    const a = await db().doc(`staffAttendanceAssignments/${uid}`).get();
    const n = now();
    const events = await db()
      .collection(`staffAttendances/${uid}/days/${n.day}/events`)
      .get();
    const scheduleInfo = a.get("enabled") ? await schedule(uid) : null;
    const shifts = await Promise.all(
      (scheduleInfo?.shifts ?? []).map(async (s: any) => ({
        ...s,
        siteName:
          (await db().doc(`staffAttendanceSites/${s.siteId}`).get()).get(
            "name",
          ) ?? s.siteId,
      })),
    );
    return {
      enabled: attendanceEnabled,
      assigned: a.get("enabled") === true,
      day: n.day,
      device: c.get("status") ?? "missing",
      face: f.get("status") ?? "missing",
      shifts,
      events: events.docs.map((x) => ({
        id: x.id,
        action: x.get("action"),
        shiftId: x.get("shift")?.id,
      })),
    };
  }
  requireEnabled();
  const { n, p, policyId, shifts } = await schedule(uid);
  const c = await cred(uid).get(),
    f = await face(uid).get();
  if (c.get("status") !== "approved" || f.get("status") !== "validated")
    return fail("Cần Passkey được duyệt và khuôn mặt hợp lệ");
  if (d.action === "list") return { day: n.day, shifts };
  const shift = shifts.find((s: any) => s.id === d.shiftId);
  if (!shift || !["checkIn", "checkOut"].includes(d.action))
    return fail("Ca hoặc lượt không hợp lệ");
  const location = await gps(shift.siteId, d.location);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: [{ id: c.get("id") }],
  });
  const key = randomUUID();
  await session(key).create({
    uid,
    kind: "attendance",
    status: "pending",
    challenge: options.challenge,
    challengeExpiresAt: Date.now() + 90000,
    expiresAt: Date.now() + 180000,
    day: n.day,
    policyId,
    policyVersion: p.version,
    shift,
    action: d.action,
    location,
    credentialId: c.get("id"),
    faceVersion: f.get("validatedVersion"),
    lateGraceMinutes: p.lateGraceMinutes,
    earlyGraceMinutes: p.earlyGraceMinutes,
  });
  return { sessionId: key, options };
});
export const verifyStaffPasskey = onCall(base, async (r) => {
  requireEnabled();
  const uid = uidOf(r);
  await staff(uid);
  const ref = session(r.data.sessionId),
    s = await ref.get(),
    c = await cred(uid).get();
  if (
    s.get("uid") !== uid ||
    s.get("kind") !== "attendance" ||
    s.get("status") !== "pending" ||
    s.get("challengeExpiresAt") < Date.now() ||
    c.get("status") !== "approved" ||
    c.get("id") !== s.get("credentialId")
  )
    return fail("Phiên hoặc thiết bị không hợp lệ");
  const result = await verifyAuthenticationResponse({
    response: r.data.response,
    expectedChallenge: s.get("challenge"),
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: {
      id: c.get("id"),
      publicKey: Buffer.from(c.get("publicKey"), "base64"),
      counter: c.get("counter"),
    },
  });
  if (!result.verified) return fail("Xác thực Passkey thất bại");
  await db().runTransaction(async (tx) => {
    const [fresh, device] = await Promise.all([tx.get(ref), tx.get(cred(uid))]);
    if (
      fresh.get("status") !== "pending" ||
      fresh.get("challengeExpiresAt") < Date.now() ||
      device.get("status") !== "approved" ||
      device.get("id") !== c.get("id") ||
      device.get("counter") !== c.get("counter")
    )
      return fail("Phiên hoặc credential đã thay đổi");
    tx.update(cred(uid), { counter: result.authenticationInfo.newCounter });
    tx.update(ref, { status: "passkeyVerified" });
  });
  return { ok: true };
});
export const finishStaffAttendance = onCall(
  { ...base, secrets: [aiUrl, media] },
  async (r) => {
    requireEnabled();
    const uid = uidOf(r);
    await staff(uid);
    const ref = session(r.data.sessionId),
      s = await ref.get(),
      d = s.data();
    if (!d || d.uid !== uid || d.kind !== "attendance")
      return fail("Phiên không hợp lệ");
    if (d.status === "completed") return { ok: true, eventId: d.eventId };
    if (d.status !== "passkeyVerified" || d.expiresAt < Date.now())
      return fail("Phiên hết hạn hoặc chưa xác thực Passkey");
    const b = jpeg(r.data.image),
      location = await gps(d.shift.siteId, r.data.location),
      current = await schedule(uid);
    if (
      current.n.day !== d.day ||
      current.policyId !== d.policyId ||
      current.p.version !== d.policyVersion
    )
      return fail("Lịch đã thay đổi");
    const f = await face(uid).get();
    if (
      f.get("status") !== "validated" ||
      f.get("validatedVersion") !== d.faceVersion
    )
      return fail("Khuôn mặt đã thay đổi");
    const embedding = await face(uid)
      .collection("embeddings")
      .doc(`v${d.faceVersion}`)
      .get();
    const day = db().doc(`staffAttendances/${uid}/days/${d.day}`),
      eventId = `${d.shift.id}_${d.action}`,
      event = day.collection("events").doc(eventId);
    await db().runTransaction(async (tx) => {
      const [fresh, existing, device] = await Promise.all([
        tx.get(ref),
        tx.get(event),
        tx.get(cred(uid)),
      ]);
      if (
        fresh.get("status") !== "passkeyVerified" ||
        fresh.get("expiresAt") < Date.now() ||
        existing.exists ||
        device.get("status") !== "approved" ||
        device.get("id") !== d.credentialId
      )
        return fail("Lượt đã tồn tại hoặc phiên không hợp lệ");
      tx.update(ref, {
        status: "processing",
        processingAt: stamp(),
        evidenceKey: `CTEdu/staff-attendance/evidence/${uid}/${d.day.replace(/-/g, "/")}/${ref.id}-${d.action}.jpg`,
        imageSha256: hash(b),
      });
    });
    try {
      const check = await ai("/verify", {
        imageBase64: b.toString("base64"),
        referenceEmbedding: embedding.get("embedding"),
      });
      if (
        check.match !== true ||
        check.modelVersion !== embedding.get("modelVersion") ||
        !Number.isFinite(check.score) ||
        !Number.isFinite(check.threshold) ||
        check.score < check.threshold
      )
        return fail("Khuôn mặt không trùng khớp");
      const { s3, bucket } = storage(),
        key = `CTEdu/staff-attendance/evidence/${uid}/${d.day.replace(/-/g, "/")}/${ref.id}-${d.action}.jpg`,
        sha256 = hash(b);
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: b,
          ContentType: "image/jpeg",
          Metadata: { sha256 },
        }),
      );
      await db().runTransaction(async (tx) => {
        const [
          fresh,
          existing,
          device,
          profile,
          assignment,
          user,
          site,
          policies,
        ] = await Promise.all([
          tx.get(ref),
          tx.get(event),
          tx.get(cred(uid)),
          tx.get(face(uid)),
          tx.get(db().doc(`staffAttendanceAssignments/${uid}`)),
          tx.get(db().doc(`users/${uid}`)),
          tx.get(db().doc(`staffAttendanceSites/${d.shift.siteId}`)),
          tx.get(
            db()
              .collection(`staffAttendancePolicies/${d.policyId}/versions`)
              .where("effectiveFrom", "<=", d.day)
              .orderBy("effectiveFrom", "desc"),
          ),
        ]);
        const latest = policies.docs
          .map((x) => x.data())
          .sort(
            (a, b) =>
              b.effectiveFrom.localeCompare(a.effectiveFrom) ||
              b.version - a.version,
          )[0];
        if (
          !latest ||
          latest.version !== d.policyVersion ||
          site.get("active") !== true ||
          !user
            .get("roleIds")
            ?.some((x: string) => ["teacher", "admin"].includes(x))
        )
          return fail("Lịch, cơ sở hoặc quyền đã thay đổi");
        const rad = Math.PI / 180,
          lat = site.get("latitude"),
          lng = site.get("longitude"),
          a =
            Math.sin(((location.lat - lat) * rad) / 2) ** 2 +
            Math.cos(location.lat * rad) *
              Math.cos(lat * rad) *
              Math.sin(((location.lng - lng) * rad) / 2) ** 2;
        if (
          location.accuracy > site.get("maxAccuracyMeters") ||
          6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a))) >
            site.get("radiusMeters")
        )
          return fail("Cấu hình GPS đã thay đổi");
        if (
          fresh.get("status") !== "processing" ||
          existing.exists ||
          device.get("status") !== "approved" ||
          device.get("id") !== d.credentialId ||
          profile.get("status") !== "validated" ||
          profile.get("validatedVersion") !== d.faceVersion ||
          !assignment.get("enabled") ||
          assignment.get("policyId") !== d.policyId ||
          user.get("status") !== "active" ||
          now().day !== d.day
        )
          return fail("Điều kiện chấm công đã thay đổi");
        const minute = now().minute,
          lateMinutes =
            d.action === "checkIn"
              ? Math.max(0, minute - d.shift.startMinute - d.lateGraceMinutes)
              : 0,
          earlyMinutes =
            d.action === "checkOut"
              ? Math.max(0, d.shift.endMinute - minute - d.earlyGraceMinutes)
              : 0;
        tx.create(event, {
          uid,
          day: d.day,
          shift: d.shift,
          action: d.action,
          policyId: d.policyId,
          policyVersion: d.policyVersion,
          location,
          credentialId: d.credentialId,
          faceVersion: d.faceVersion,
          score: check.score,
          threshold: check.threshold,
          modelVersion: check.modelVersion,
          evidence: { objectKey: key, sha256, sizeBytes: b.length },
          lateMinutes,
          earlyMinutes,
          recordedAt: stamp(),
          sessionId: ref.id,
        });
        tx.set(
          day,
          {
            uid,
            date: d.day,
            eventCount: FieldValue.increment(1),
            updatedAt: stamp(),
          },
          { merge: true },
        );
        tx.update(ref, { status: "completed", eventId });
      });
      return { ok: true, eventId };
    } catch (e) {
      await db()
        .runTransaction(async (tx) => {
          const fresh = await tx.get(ref);
          if (fresh.get("status") === "processing")
            tx.update(ref, {
              status: "failed",
              cleanupRequired: true,
              failedAt: stamp(),
            });
        })
        .catch(() => {});
      throw e;
    }
  },
);
