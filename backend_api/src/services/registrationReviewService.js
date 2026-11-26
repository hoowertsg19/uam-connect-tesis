const jwt = require("jsonwebtoken");
const { z } = require("zod");
const pilot = require("../config/academicPilot");
const fail = (message, statusCode = 401) =>
  Object.assign(new Error(message), { statusCode });
const schema = z
  .object({
    firstName: z.string().trim().min(1).max(120),
    lastName: z.string().trim().min(1).max(120),
    major: z.string().trim().min(1).max(180),
    gender: z.string().trim().max(50).nullable().optional(),
    graduationYear: z.number().int().min(1980).max(2100).nullable().optional(),
  })
  .strict();
function createRegistrationReviewService({
  db,
  secret = () => process.env.JWT_SECRET,
} = {}) {
  const client = () => db || require("../config/prisma");
  const key = () => {
    const value = secret();
    if (!value)
      throw fail("La revisión del registro no está configurada.", 503);
    return value;
  };
  const assertUser = (user, claims) => {
    if (
      !user ||
      user.deactivatedAt ||
      !pilot.allowsAccount(user) ||
      !user.studentProfile ||
      !user.emailVerifiedAt ||
      !["STUDENT", "ALUMNI"].includes(user.role) ||
      (claims &&
        ((claims.authVersion || 0) !== user.authVersion ||
          claims.role !== user.role))
    )
      throw fail("La revisión expiró. Inicia sesión para continuar.");
  };
  async function verify(token, tx = client()) {
    let claims;
    try {
      claims = jwt.verify(token, key(), { algorithms: ["HS256"] });
    } catch {
      throw fail("La revisión expiró. Inicia sesión para continuar.");
    }
    if (
      claims.purpose !== "REGISTRATION_REVIEW" ||
      typeof claims.userId !== "string"
    )
      throw fail("Token de revisión inválido.");
    const user = await tx.user.findUnique({
      where: { id: claims.userId },
      include: { studentProfile: true },
    });
    assertUser(user, claims);
    return { user, claims };
  }
  const profile = (user) => ({
    cif: user.studentProfile.cif,
    firstName: user.studentProfile.firstName,
    lastName: user.studentProfile.lastName,
    major: user.studentProfile.major,
    gender: user.studentProfile.gender,
    graduationYear: user.studentProfile.graduationYear,
    role: user.role,
    email: user.email,
    approvalStatus: user.approvalStatus,
  });
  const signReview = (user) => jwt.sign(
    { userId: user.id, role: user.role, authVersion: user.authVersion || 0, purpose: "REGISTRATION_REVIEW" },
    key(), { expiresIn: "15m", algorithm: "HS256" },
  );
  const assertPending = (user) => {
    if (user.studentProfile.registrationReviewedAt)
      throw fail("La revisión del registro ya fue completada.", 409);
  };
  return {
    async issue(requestId) {
      const challenge = await client().emailVerificationChallenge.findUnique({
        where: { id: requestId },
      });
      if (!challenge?.consumedAt) throw fail("Primero confirma tu correo.");
      const user = await client().user.findUnique({
        where: { id: challenge.userId },
        include: { studentProfile: true },
      });
      assertUser(user);
      assertPending(user);
      return signReview(user);
    },
    async resume(userId) {
      const user = await client().user.findUnique({ where: { id: userId }, include: { studentProfile: true } });
      assertUser(user);
      assertPending(user);
      return signReview(user);
    },
    async getProfile(token) {
      const { user } = await verify(token);
      return profile(user);
    },
    async complete(token, body) {
      const parsed = schema.safeParse(body);
      if (!parsed.success)
        throw fail("Revisa nombres, apellidos y datos académicos.", 400);
      const { claims } = await verify(token);
      return client().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${claims.userId} FOR UPDATE`;
        const { user } = await verify(token, tx);
        if (user.studentProfile.registrationReviewedAt) {
          const existing = user.studentProfile;
          const same = existing.firstName === parsed.data.firstName &&
            existing.lastName === parsed.data.lastName &&
            existing.major === parsed.data.major &&
            (existing.gender || null) === (parsed.data.gender || null) &&
            (existing.graduationYear ?? null) === (parsed.data.graduationYear ?? null);
          if (!same) throw fail("La revisión del registro ya fue completada.", 409);
          return { completed: true, approvalStatus: user.approvalStatus };
        }
        await tx.studentProfile.update({
          where: { userId: user.id },
          data: {
            ...parsed.data,
            gender: parsed.data.gender || null,
            graduationYear: parsed.data.graduationYear ?? null,
            registrationReviewedAt: new Date(),
          },
        });
        await tx.activityLog.create({
          data: {
            userId: user.id,
            subjectUserId: user.id,
            actionType: "Datos de registro revisados por su titular",
            entityName: "StudentProfile",
            details: JSON.stringify({ fields: Object.keys(parsed.data) }),
          },
        });
        return { completed: true, approvalStatus: user.approvalStatus };
      });
    },
  };
}
module.exports = { createRegistrationReviewService };
