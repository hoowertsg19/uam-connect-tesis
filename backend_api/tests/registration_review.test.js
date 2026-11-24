const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const {
  createRegistrationReviewService,
} = require("../src/services/registrationReviewService");
const secret = require("node:crypto").randomBytes(32).toString("hex");
function fixture() {
  const user = {
    id: "u",
    email: "test@uamv.edu.ni",
    emailVerifiedAt: new Date(),
    role: "ALUMNI",
    approvalStatus: "PENDING",
    authVersion: 0,
    studentProfile: {
      userId: "u",
      cif: "22010001",
      firstName: "Ana María",
      lastName: "López Pérez",
      major: "Sistemas",
      gender: "Femenino",
      graduationYear: 2025,
    },
  };
  let consumedAt = new Date();
  const db = {
    user: { findUnique: async () => user },
    emailVerificationChallenge: {
      findUnique: async () => ({ userId: "u", consumedAt }),
    },
    studentProfile: {
      update: async ({ where, data }) => {
        assert.equal(where.userId, "u");
        Object.assign(user.studentProfile, data);
        return user.studentProfile;
      },
    },
    activityLog: { create: async () => ({}) },
    $queryRaw: async () => [],
    $transaction: async (fn) => fn(db),
  };
  return {
    user,
    db,
    setConsumed: (value) => (consumedAt = value),
    service: createRegistrationReviewService({ db, secret: () => secret }),
  };
}
test("sólo OTP consumido y correo confirmado permiten precarga propia", async () => {
  const f = fixture();
  f.setConsumed(null);
  await assert.rejects(f.service.issue("request"), (e) => e.statusCode === 401);
  f.setConsumed(new Date());
  f.user.emailVerifiedAt = null;
  await assert.rejects(f.service.issue("request"));
  f.user.emailVerifiedAt = new Date();
  const token = await f.service.issue("request");
  assert.equal(jwt.verify(token, secret).purpose, "REGISTRATION_REVIEW");
  assert.equal((await f.service.getProfile(token)).firstName, "Ana María");
  await assert.rejects(
    f.service.getProfile(
      jwt.sign({ userId: "u", role: "ALUMNI", authVersion: 0 }, secret),
    ),
  );
  f.user.authVersion++;
  await assert.rejects(f.service.getProfile(token));
});
test("confirmar datos no cambia CIF/correo/rol ni aprueba egresado", async () => {
  const f = fixture();
  const token = await f.service.issue("request");
  const body = {
    firstName: "Ana María",
    lastName: "López Pérez",
    major: "Sistemas",
    gender: "Mujer",
    graduationYear: 2026,
  };
  await f.service.complete(token, body);
  assert.ok(f.user.studentProfile.registrationReviewedAt instanceof Date);
  assert.equal(f.user.studentProfile.graduationYear, 2026);
  assert.equal(f.user.approvalStatus, "PENDING");
  assert.equal(f.user.studentProfile.cif, "22010001");
  await assert.rejects(
    f.service.complete(token, { ...body, cif: "22010002" }),
    (e) => e.statusCode === 400,
  );
});
test("revisión se reanuda con la cuenta autenticada y correo confirmado", async () => {
  const f = fixture();
  const token = await f.service.resume("u");
  const claims = jwt.verify(token, secret);
  assert.equal(claims.userId, "u");
  assert.equal(claims.purpose, "REGISTRATION_REVIEW");
  assert.equal(claims.exp - claims.iat, 900);
  f.user.emailVerifiedAt = null;
  await assert.rejects(f.service.resume("u"));
});
test("completar es idempotente y un token previo no modifica identidad revisada", async () => {
  const f = fixture();
  const first = await f.service.resume("u");
  const second = await f.service.resume("u");
  const data = { firstName: "Ana María", lastName: "López Pérez", major: "Sistemas", gender: "Mujer", graduationYear: 2026 };
  const result = await f.service.complete(first, data);
  assert.equal(result.completed, true);
  const reviewedAt = f.user.studentProfile.registrationReviewedAt;
  const retry = await f.service.complete(first, data);
  assert.equal(retry.completed, true);
  assert.equal(f.user.studentProfile.registrationReviewedAt, reviewedAt);
  await assert.rejects(f.service.complete(second, { ...data, firstName: "Otra" }), e => e.statusCode === 409);
  assert.equal(f.user.studentProfile.firstName, "Ana María");
  await assert.rejects(f.service.resume("u"), e => e.statusCode === 409);
});
test("padrón conserva nombres estructurados y datos académicos sin inferir apellidos", async () => {
  const {
    prepareInstitutionalRoster,
  } = require("../src/services/institutionalRosterService");
  const result = await prepareInstitutionalRoster({
    records: [
      {
        cif: "22010001",
        academicStatus: "STUDENT",
        firstName: "Ana María",
        lastName: "López Pérez",
        email: "test@uamv.edu.ni",
        major: "Sistemas",
        gender: "Femenino",
        graduationYear: 2027,
        faculty: "Ingeniería",
      },
    ],
  });
  assert.equal(result.records[0].firstName, "Ana María");
  assert.equal(result.records[0].lastName, "López Pérez");
  assert.equal(result.records[0].graduationYear, 2027);
  assert.equal(result.records[0].gender, "Femenino");
});
