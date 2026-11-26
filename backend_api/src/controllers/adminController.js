/**
 * src/controllers/adminController.js
 * Panel de Administrador — Bolsa de Trabajo UAM (UAM Connect)
 *
 * Alineado con RF-01, RF-04, RF-08, RF-10, RN-01..RN-15, CA-01, CA-03, CA-04, CA-08, CA-10,
 * Tabla C4 (eventos de auditoría) y Tabla 9 (6 grupos de indicadores P8).
 */

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const {buildXlsxReportBuffer,buildPdfReportBuffer}=require('../services/operationalReportExport');
const internshipReport = require('../services/institutionalInternshipReport');
const { logFailure } = require('../utils/logFailure');
const { isCif } = require('../middlewares/participantCifLogin');
const prisma = require('../config/prisma');
const { invalidFilter, readCompanyProfileId } = require('../utils/queryFilters');
const { InstitutionalRosterError } = require('../services/institutionalRosterService');
const rosterSource = require('../services/institutionalRosterSource');
const { encryptSecurityMail } = require('../services/securityChallengeService');
const {
  recordJobEvent,
  recordApprovalDecision,
  recordStudentVerificationEvent,
  institutionalAuditEvidence,
} = require('../services/auditService');
const {
  enqueueNotification,
  runPeriodicAlerts,
} = require('../services/notificationOutboxService');

const response = (res, statusCode, success, data, message, extra = {}) =>
  res.status(statusCode).json({ success, data, message, ...extra });

const generateTempPassword = () => {
  return `UAM${crypto.randomBytes(3).toString('hex').toUpperCase()}!`;
};

const getPeriodConfig = (period) => {
  const now = new Date();

  const startOfDay = (date) => {
    const next = new Date(date);
    next.setHours(0, 0, 0, 0);
    return next;
  };

  const endOfDay = (date) => {
    const next = new Date(date);
    next.setHours(23, 59, 59, 999);
    return next;
  };

  const startOfWeek = (date) => {
    const next = startOfDay(date);
    next.setDate(next.getDate() - next.getDay());
    return next;
  };

  const startOfMonth = (date) => {
    const next = startOfDay(date);
    next.setDate(1);
    return next;
  };

  const startOfYear = (date) => {
    const next = startOfDay(date);
    next.setMonth(0, 1);
    return next;
  };

  const buildRange = (currentStart, previousOffset) => {
    const currentEnd = endOfDay(now);
    const previousEnd = new Date(currentStart);
    previousEnd.setMilliseconds(-1);

    const previousStart = new Date(currentStart);
    previousOffset(previousStart);

    return { currentStart, currentEnd, previousStart, previousEnd };
  };

  switch (period) {
    case 'week':
      return buildRange(startOfWeek(now), (date) => date.setDate(date.getDate() - 7));
    case 'year':
      return buildRange(startOfYear(now), (date) => date.setFullYear(date.getFullYear() - 1));
    case 'month':
    default:
      return buildRange(startOfMonth(now), (date) => date.setMonth(date.getMonth() - 1));
  }
};

/**
 * Valida la contraseña del administrador si fue enviada en el payload.
 */
const verifyOptionalAdminPassword = async (adminUserId, adminPassword) => {
  const adminUser = await prisma.user.findUnique({ where: { id: adminUserId } });
  if (!adminUser) {
    const err = new Error('Credenciales de sesión de administrador no válidas.');
    err.statusCode = 404;
    throw err;
  }

  if (typeof adminPassword === 'string' && adminPassword.length > 0) {
    const isMatch = await bcrypt.compare(adminPassword, adminUser.passwordHash);
    if (!isMatch) {
      const err = new Error('Contraseña de administrador incorrecta. Operación denegada.');
      err.statusCode = 401;
      throw err;
    }
  }

  return adminUser;
};

// ═════════════════════════════════════════════════════════════════════════════
// A) getDashboardStats
// ═════════════════════════════════════════════════════════════════════════════
const getDashboardStats = async (req, res) => {
  try {
    const period = ['week', 'month', 'year'].includes(req.query.period)
      ? req.query.period
      : 'month';

    const chartEnd = new Date();
    const chartStart = new Date();
    chartStart.setDate(chartStart.getDate() - 7);

    const { currentStart, currentEnd, previousStart, previousEnd } = getPeriodConfig(period);

    const [
      pendingCompaniesCount,
      pendingJobsCount,
      pendingAlumniCount,
      activeCompaniesTotal,
      activeCompaniesCurrent,
      activeCompaniesPrevious,
      publishedJobsTotal,
      publishedJobsCurrent,
      publishedJobsPrevious,
      acceptedAppsAll,
      acceptedAppsCurrent,
      acceptedAppsPrevious,
      recentJobs,
      recentApplications,
      recentActivityData,
    ] = await Promise.all([
      prisma.companyProfile.count({ where: { approvalStatus: 'PENDING' } }),
      prisma.job.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.user.count({ where: { role: 'ALUMNI', approvalStatus: 'PENDING' } }),
      prisma.companyProfile.count({ where: { approvalStatus: 'APPROVED' } }),
      prisma.companyProfile.count({
        where: {
          approvalStatus: 'APPROVED',
          user: { is: { createdAt: { gte: currentStart, lte: currentEnd } } },
        },
      }),
      prisma.companyProfile.count({
        where: {
          approvalStatus: 'APPROVED',
          user: { is: { createdAt: { gte: previousStart, lte: previousEnd } } },
        },
      }),
      prisma.job.count({ where: { status: 'OPEN' } }),
      prisma.job.count({ where: { status: 'OPEN', createdAt: { gte: currentStart, lte: currentEnd } } }),
      prisma.job.count({ where: { status: 'OPEN', createdAt: { gte: previousStart, lte: previousEnd } } }),
      prisma.application.findMany({ where: { status: 'ACCEPTED' }, select: { userId: true } }),
      prisma.application.findMany({
        where: { status: 'ACCEPTED', updatedAt: { gte: currentStart, lte: currentEnd } },
        select: { userId: true },
      }),
      prisma.application.findMany({
        where: { status: 'ACCEPTED', updatedAt: { gte: previousStart, lte: previousEnd } },
        select: { userId: true },
      }),
      prisma.job.findMany({
        where: { publishedAt: { gte: chartStart, lte: chartEnd } },
        select: { publishedAt: true },
      }),
      prisma.application.findMany({
        where: { appliedAt: { gte: chartStart, lte: chartEnd } },
        select: { appliedAt: true },
      }),
      prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          user: {
            select: {
              email: true,
              adminProfile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
    ]);

    const calculateTrend = (current, previous) =>
      previous === 0
        ? current > 0
          ? 100
          : 0
        : parseFloat((((current - previous) / previous) * 100).toFixed(1));

    // RN-14: Participantes únicos seleccionados en plataforma (sin seguimiento post-contratación)
    const selectedParticipantsTotal = new Set(acceptedAppsAll.map((a) => a.userId)).size;
    const selectedCurrent = new Set(acceptedAppsCurrent.map((a) => a.userId)).size;
    const selectedPrevious = new Set(acceptedAppsPrevious.map((a) => a.userId)).size;
    const selectedTrend = calculateTrend(selectedCurrent, selectedPrevious);

    const days = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
    const weeklyChartData = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date(chartEnd);
      date.setDate(date.getDate() - i);
      const startOfDay = new Date(date.setHours(0, 0, 0, 0));
      const endOfDay = new Date(date.setHours(23, 59, 59, 999));

      const publicadas = recentJobs.filter(
        (j) => j.publishedAt >= startOfDay && j.publishedAt <= endOfDay,
      ).length;
      const aplicaciones = recentApplications.filter(
        (a) => a.appliedAt >= startOfDay && a.appliedAt <= endOfDay,
      ).length;

      weeklyChartData.push({
        name: days[startOfDay.getDay()],
        publicadas,
        aplicaciones,
      });
    }

    return response(
      res,
      200,
      true,
      {
        metrics: {
          pendingTasks: {
            value: pendingCompaniesCount + pendingJobsCount + pendingAlumniCount,
            trend: 0,
            breakdown: {
              companies: pendingCompaniesCount,
              jobs: pendingJobsCount,
              alumni: pendingAlumniCount,
            },
          },
          activeCompanies: {
            value: activeCompaniesTotal,
            trend: calculateTrend(activeCompaniesCurrent, activeCompaniesPrevious),
          },
          publishedJobs: {
            value: publishedJobsTotal,
            trend: calculateTrend(publishedJobsCurrent, publishedJobsPrevious),
          },
          selectedParticipants: {
            value: selectedParticipantsTotal,
            trend: selectedTrend,
            disclaimer:
              'Participantes con al menos una postulación seleccionada (ACCEPTED) en plataforma (RN-14).',
          },
          // Alias de compatibilidad para vistas antiguas
          placementRate: {
            value: selectedParticipantsTotal,
            trend: selectedTrend,
          },
        },
        weeklyChartData,
        recentActivity: recentActivityData,
      },
      'Estadísticas y actividades del dashboard obtenidas exitosamente.',
    );
  } catch (error) {
    console.error('[adminController] getDashboardStats:', error.message);
    return response(res, 500, false, null, 'Error interno al obtener estadísticas.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// B) Padrón Institucional y Verificación de Participantes (P6 — RF-01, RF-08, EV_ID_01, EV_ID_02)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * POST /api/admin/institutional-records/import
 * Body JSON { records, sourceBatch } o multipart { file: XLSX, sourceBatch|batchName }.
 * El XLSX valida Padron y la hoja opcional Matriculas antes de activar la fuente.
 */
const importInstitutionalRecords = async(req,res)=>{
  try{
    if(!req.file?.buffer)return response(res,400,false,null,'Selecciona el Excel institucional XLSX. Los lotes JSON no activan una fuente.',{code:'XLSX_REQUIRED'});
    const result=await rosterSource.activateRoster({buffer:req.file.buffer,filename:req.file.originalname,actorUserId:req.user.userId});
    return response(res,200,true,result,'Excel validado y activado como fuente institucional.');
  }catch(error){return response(res,error instanceof InstitutionalRosterError?400:error.statusCode||500,false,{rejected:error.rejected||[]},error.statusCode||error instanceof InstitutionalRosterError?error.message:'No se pudo activar el Excel institucional.',{code:error.code||'INVALID_INSTITUTIONAL_ROSTER'});}
};

/**
 * GET /api/admin/institutional-records
 */
const listInstitutionalRecords=async(req,res)=>{
  const pilot = require('../config/academicPilot');
  if (req.query.scope === 'academic-pilot' && (!pilot.enabled() || !pilot.mayOperate(req.user))) {
    return response(res,403,false,null,'La consulta del padrón sintético requiere el operador designado.');
  }
  try {
    const data = await rosterSource.listRecords(req.query);
    return response(res,200,true,{ ...data, ...(pilot.enabled() && pilot.mayOperate(req.user) && { pilotAvailable: true }) },
      'Fuente institucional vigente.');
  }
  catch(e){return response(res,e.statusCode||503,false,null,e.message,{code:e.code||'INSTITUTIONAL_SOURCE_UNAVAILABLE'});}
};

/**
 * GET /api/admin/participants
 */
const listParticipants = async (req, res) => {
  try {
    const roleFilter =
      typeof req.query?.role === 'string' ? req.query.role.trim().toUpperCase() : '';
    const approvalStatusFilter =
      typeof req.query?.approvalStatus === 'string'
        ? req.query.approvalStatus.trim().toUpperCase()
        : '';
    const search = typeof req.query?.search === 'string' ? req.query.search.trim() : '';

    const where = {
      role:
        roleFilter && ['STUDENT', 'ALUMNI'].includes(roleFilter)
          ? roleFilter
          : { in: ['STUDENT', 'ALUMNI'] },
      ...(approvalStatusFilter && ['PENDING', 'APPROVED', 'REJECTED'].includes(approvalStatusFilter)
        ? { approvalStatus: approvalStatusFilter }
        : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { studentProfile: { is: { cif: { contains: search } } } },
              { studentProfile: { is: { firstName: { contains: search, mode: 'insensitive' } } } },
              { studentProfile: { is: { lastName: { contains: search, mode: 'insensitive' } } } },
              { studentProfile: { is: { major: { contains: search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        role: true,
        approvalStatus: true,
        deactivatedAt: true,
        verifiedAt: true,
        emailVerifiedAt: true,
        profilePictureUrl: true,
        createdAt: true,
        studentProfile: {
          include: {
            institutionalRecord: true,
          },
        },
        _count: {
          select: { applications: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let currentSource;
    try {currentSource=await rosterSource.readActive();}catch(e){if(e.code!=='INSTITUTIONAL_SOURCE_UNAVAILABLE')throw e;currentSource={records:[]};}
    const byCif=new Map(currentSource.records.map(r=>[r.cif,r]));
    const participants=users.map(u=>{
      const record=byCif.get(u.studentProfile?.cif);
      const institutionalMatch=Boolean(record?.active&&record.academicStatus===u.role&&record.institutionalEmail?.toLowerCase()===u.email.toLowerCase());
      return {...u,emailVerified:Boolean(u.emailVerifiedAt),institutionalMatch,studentProfile:u.studentProfile?{...u.studentProfile,institutionalRecord:null}:null};
    });
    return response(
      res,
      200,
      true,
      participants,
      `Se encontraron ${users.length} participante(s).`,
    );
  } catch (error) {
    console.error('[adminController] listParticipants:', error);
    return response(res, 500, false, null, 'Error interno al listar participantes.');
  }
};

// El CIF confirmado vincula la operación a la misma cuenta que vio el operador.
const deactivateParticipant = async (req, res) => {
  const { userId } = req.params;
  const { cif } = req.body ?? {};
  if (!isCif(cif) || !/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
    return response(res, 400, false, null, 'Confirma el CIF exacto de ocho dígitos.');
  }
  const pilot = require('../config/academicPilot');
  if (pilot.enabled() && (!pilot.mayOperate(req.user) || !pilot.isPilotCif(cif))) {
    return response(res,403,false,null,'La desactivación del piloto sólo se permite para cuentas sintéticas autorizadas.');
  }
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const user = await tx.user.findFirst({
        where: { id: userId, role: { in: ['STUDENT', 'ALUMNI'] }, studentProfile: { is: { cif } }, ...pilot.participantWhere() },
        select: { deactivatedAt: true },
      });
      if (!user) return null;
      if (user.deactivatedAt) return user;

      const now = new Date();
      const updated = await tx.user.update({
        where: { id: userId },
        data: { deactivatedAt: now, authVersion: { increment: 1 } },
        select: { deactivatedAt: true },
      });
      // Espera rotaciones en curso antes de consumir sus credenciales vigentes.
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.authRefreshToken.updateMany({
        where: { session: { userId }, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.activityLog.create({
        data: {
          userId: req.user.userId, subjectUserId: userId,
          entityName: 'User', actionType: 'Cuenta de participante desactivada',
        },
      });
      return updated;
    });
    if (!result) return response(res, 404, false, null, 'No encontramos una cuenta de participante con ese CIF.');
    return response(res, 200, true, { userId, ...result }, 'Cuenta desactivada. Sus sesiones fueron revocadas.');
  } catch (error) {
    logFailure('[adminController] deactivateParticipant', error);
    return response(res, 500, false, null, 'No se pudo desactivar la cuenta.');
  }
};

/**
 * PATCH /api/admin/students/:userId/verify
 * Cotejo institucional explícito de estudiante (`EV_ID_01`, RF-01, CA-01).
 */
const verifyStudent=async(req,res)=>{
  try{
    const userId=req.params.userId;const result=String(req.body?.verificationResult||'VERIFIED').toUpperCase();const reason=String(req.body?.reason||'').trim();
    if(!['VERIFIED','REJECTED'].includes(result)||reason.length<5)return response(res,400,false,null,'Indica un resultado válido y un motivo de al menos cinco caracteres.');
    const changed=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const user=await tx.user.findUnique({where:{id:userId},include:{studentProfile:true}});
      if(!user||user.role!=='STUDENT')throw Object.assign(new Error('Estudiante no encontrado.'),{statusCode:404});
      const match=await rosterSource.lookupCif(user.studentProfile?.cif,tx,{includeUnmatched:true});
      if(result==='VERIFIED'&&(!user.emailVerifiedAt||!match?.record?.active||match.record.academicStatus!=='STUDENT'||match.record.institutionalEmail?.toLowerCase()!==user.email.toLowerCase()))throw Object.assign(new Error('Se requieren coincidencia vigente en Excel y titularidad confirmada por correo.'),{statusCode:409,code:'EMAIL_VERIFICATION_REQUIRED'});
      const evidence = await institutionalAuditEvidence(tx, user, match);
      if (user.approvalStatus === (result === 'VERIFIED' ? 'APPROVED' : 'REJECTED')) {
        const last = await tx.activityLog.findFirst({
          where: { subjectUserId: userId, eventType: 'EV_ID_01' },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        });
        if (last?.verificationResult === result && last.institutionalRecordId === evidence.institutionalRecordId) {
          let previous;
          try { previous = JSON.parse(last.details); } catch { /* Bitácora histórica de texto libre. */ }
          if (previous?.reason === reason && previous.sourceVersionId === evidence.metadata.sourceVersionId &&
              previous.institutionalRecordLink === evidence.metadata.institutionalRecordLink) return user;
        }
      }
      const updated=await tx.user.update({where:{id:userId},data:{verifiedAt:result==='VERIFIED'?new Date():null,approvalStatus:result==='VERIFIED'?'APPROVED':'REJECTED'}});
      await recordStudentVerificationEvent(tx,{actorUserId:req.user.userId,subjectUserId:userId,verificationResult:result,reason,...evidence});
      return updated;
    });
    return response(res,200,true,{userId,approvalStatus:changed.approvalStatus,verifiedAt:changed.verifiedAt,verificationResult:result},'Resultado de verificación registrado.');
  }catch(e){return response(res,e.statusCode||500,false,null,e.statusCode?e.message:'No se pudo verificar la cuenta.',{code:e.code});}
};

/**
 * PATCH /api/admin/alumni/:userId/decision
 * Aprobación o rechazo individual de egresado (`EV_ID_02`, RF-01, CA-01).
 */
const applyAlumniDecision=async(tx,{userId,status,reason,evidenceReference,actorUserId,batch=false})=>{
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
  const user=await tx.user.findUnique({where:{id:userId},include:{studentProfile:true}});
  if(!user||user.role!=='ALUMNI')throw Object.assign(new Error('Egresado no encontrado.'),{statusCode:404});
  if(user.approvalStatus!=='PENDING')throw Object.assign(new Error('La solicitud ya fue resuelta.'),{statusCode:409});
  const match=await rosterSource.lookupCif(user.studentProfile?.cif,tx,{includeUnmatched:true});
  const coincident=Boolean(match?.record?.active&&match.record.academicStatus==='ALUMNI'&&match.record.institutionalEmail?.toLowerCase()===user.email.toLowerCase());
  if(status==='APPROVED'&&!user.emailVerifiedAt)throw Object.assign(new Error('El egresado debe confirmar primero su correo.'),{statusCode:409});
  if(status==='APPROVED'&&!coincident&&(batch||match?.record||!evidenceReference||evidenceReference.length<5||!reason||reason.length<5))throw Object.assign(new Error('La excepción requiere decisión individual, motivo y referencia de evidencia institucional autorizada.'),{statusCode:409});
  const updated=await tx.user.update({where:{id:userId},data:{approvalStatus:status,verifiedAt:status==='APPROVED'?new Date():null,institutionalExceptionApproved:status==='APPROVED'&&!coincident}});
  const evidence = await institutionalAuditEvidence(tx, user, match);
  const decision=await recordApprovalDecision(tx,{eventType:'EV_ID_02',targetType:'ALUMNI',status,reason:reason||'Coincidencia de Excel y correo verificado revisada por coordinación.',decidedById:actorUserId,subjectUserId:userId,institutionalRecordId:evidence.institutionalRecordId,metadata:{...evidence.metadata,exception:!coincident,evidenceReference:evidenceReference||null}});
  await enqueueNotification(tx,{eventKey:`EV_ID_02:${decision.id}`,userId,type:'ACCOUNT_VERIFICATION',message:status==='APPROVED'?'Tu solicitud de egresado fue aprobada.':`Tu solicitud fue rechazada: ${reason}`,metadata:{decisionId:decision.id,status}});
  return {userId,approvalStatus:updated.approvalStatus,verifiedAt:updated.verifiedAt,decisionId:decision.id};
};
const decideAlumni=async(req,res)=>{
  try{const status=String(req.body?.status||req.body?.decision||'').toUpperCase();const reason=String(req.body?.reason||'').trim();
    if(!['APPROVED','REJECTED'].includes(status)||(status==='REJECTED'&&reason.length<5))return response(res,400,false,null,'Indica un estado y motivo válidos.');
    const result=await prisma.$transaction(tx=>applyAlumniDecision(tx,{userId:req.params.userId,status,reason,evidenceReference:String(req.body?.evidenceReference||'').trim(),actorUserId:req.user.userId}));
    return response(res,200,true,result,'Decisión sobre egresado registrada.');
  }catch(e){return response(res,e.statusCode||500,false,null,e.statusCode?e.message:'No se pudo resolver la solicitud.');}
};

/**
 * POST /api/admin/alumni/batch-approve
 * Aprobación o rechazo por lote de egresados (`EV_ID_02`, RF-01, RF-08).
 */
const approveAlumniBatch=async(req,res)=>{
  try{
    const ids=[...new Set(Array.isArray(req.body?.userIds)?req.body.userIds.filter(x=>typeof x==='string'):[])].sort();
    const status=String(req.body?.status||'APPROVED').toUpperCase();const reason=String(req.body?.reason||'').trim();
    if(!ids.length||ids.length>100||!['APPROVED','REJECTED'].includes(status)||(status==='REJECTED'&&reason.length<5))return response(res,400,false,null,'Lote inválido: máximo cien cuentas y motivo obligatorio para rechazar.');
    const decisions=await prisma.$transaction(async tx=>{const items=[];for(const userId of ids)items.push(await applyAlumniDecision(tx,{userId,status,reason,actorUserId:req.user.userId,batch:true}));return items;});
    return response(res,200,true,{processedCount:decisions.length,approved:status==='APPROVED'?decisions.length:0,decisions},'Lote resuelto y decisiones conservadas.');
  }catch(e){return response(res,e.statusCode||500,false,null,e.statusCode?e.message:'No se pudo resolver el lote.');}
};

const getPendingCompanies = async (req, res) => {
  try {
    const companies = await prisma.companyProfile.findMany({
      where: { approvalStatus: 'PENDING' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            createdAt: true,
          },
        },
      },
      orderBy: { user: { createdAt: 'asc' } },
    });

    return response(
      res,
      200,
      true,
      companies,
      `Se encontraron ${companies.length} empresa(s) pendiente(s) de aprobación.`,
    );
  } catch (error) {
    console.error('[adminController] getPendingCompanies:', error);
    return response(res, 500, false, null, 'Error interno al obtener empresas pendientes.');
  }
};

const listAllCompanies = async (req, res) => {
  try {
    const status =
      typeof req.query?.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const where =
      status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)
        ? { approvalStatus: status }
        : {};

    const companies = await prisma.companyProfile.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, createdAt: true } },
        _count: { select: { jobs: true } },
      },
      orderBy: { user: { createdAt: 'desc' } },
    });

    return response(
      res,
      200,
      true,
      companies,
      `Se encontraron ${companies.length} empresa(s).`,
    );
  } catch (error) {
    console.error('[adminController] listAllCompanies:', error);
    return response(res, 500, false, null, 'Error interno al listar empresas.');
  }
};

/**
 * PATCH /api/admin/companies/:companyProfileId/approve
 * Registra `ApprovalDecision` (`EV_CO_01`, `APPROVED`) y habilita la empresa (RN-02, CA-03).
 */
const approveCompany = async (req, res) => {
  try {
    const adminUserId = req.user.userId || req.user.id;
    const { companyProfileId } = req.params;
    const { adminPassword, reason } = req.body || {};

    await verifyOptionalAdminPassword(adminUserId, adminPassword);

    const company = await prisma.companyProfile.findUnique({
      where: { id: companyProfileId },
      include: { user: { select: { id: true, email: true } } },
    });

    if (!company) {
      return response(res, 404, false, null, 'Empresa no encontrada.');
    }

    if (company.approvalStatus !== 'PENDING') {
      return response(
        res,
        400,
        false,
        null,
        `La empresa ya tiene el estado: ${company.approvalStatus}. Solo se pueden aprobar empresas en estado PENDING.`,
      );
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);
    const now = new Date();

    const { updatedCompany, decision } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${companyProfileId} FOR UPDATE`;
      const current = await tx.companyProfile.findUnique({where:{id:companyProfileId}});
      if (!current || current.approvalStatus !== 'PENDING') throw Object.assign(new Error('La solicitud ya fue resuelta; recarga la bandeja.'), {statusCode:409});
      const approved = await tx.companyProfile.update({
        where: { id: companyProfileId },
        data: {
          approvalStatus: 'APPROVED',
          rejectionReason: null,
        },
      });

      await tx.user.update({
        where: { id: company.userId },
        data: {
          passwordHash,
          authVersion: { increment: 1 },
          mustChangePassword: true,
          approvalStatus: 'APPROVED',
          verifiedAt: now,
        },
      });

      const createdDecision = await recordApprovalDecision(tx, {
        eventType: 'EV_CO_01',
        targetType: 'COMPANY',
        status: 'APPROVED',
        reason: typeof reason === 'string' && reason.trim() ? reason.trim() : 'Empresa validada y aprobada por coordinación.',
        decidedById: adminUserId,
        companyProfileId: company.id,
        subjectUserId: company.userId,
        metadata: { companyName: company.companyName, nif: company.nif },
      });

      await enqueueNotification(tx, {
        eventKey: `EV_CO_01:${createdDecision.id}`,
        userId: company.userId,
        type: 'COMPANY_APPROVAL',
        message: `La solicitud de registro de "${company.companyName}" fue aprobada por la coordinación UAM.`,
        sendEmail: true,
        emailSubject: 'Tu empresa fue aprobada | UAM Connect',
        metadata: { companyProfileId: company.id, decisionId: createdDecision.id, securityPayload: encryptSecurityMail({templateId:'company-approved',companyName:company.companyName,email:company.user.email,tempPassword,text:`Tu empresa ${company.companyName} fue aprobada. Correo: ${company.user.email}. Contraseña temporal: ${tempPassword}. Debes cambiarla al ingresar.`}) },
      });

      return { updatedCompany: approved, decision: createdDecision };
    });

    return response(
      res,
      200,
      true,
      {
        companyId: updatedCompany.id,
        companyName: updatedCompany.companyName,
        approvalStatus: updatedCompany.approvalStatus,
        isApproved: updatedCompany.approvalStatus === 'APPROVED',
        decisionId: decision.id,
        emailQueued: true,
      },
      'Empresa aprobada exitosamente (EV_CO_01). El correo con las credenciales quedó en cola para su entrega.',
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message);
    }
    console.error('[adminController] approveCompany:', error);
    return response(res, 500, false, null, 'Error interno al aprobar la empresa.');
  }
};

/**
 * PATCH /api/admin/companies/:companyProfileId/reject
 * Exige `reason` obligatorio (CA-03, CP-04) y registra `ApprovalDecision` (`EV_CO_01`, `REJECTED`).
 */
const rejectCompany = async (req, res) => {
  try {
    const adminUserId = req.user.userId || req.user.id;
    const { companyProfileId } = req.params;
    const { reason, adminPassword } = req.body || {};
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';

    if (cleanReason.length < 5) {
      return response(
        res,
        400,
        false,
        null,
        'Debes especificar un motivo obligatorio (reason de al menos 5 caracteres) para rechazar una empresa (CA-03).',
        { code: 'MISSING_REJECTION_REASON' },
      );
    }

    await verifyOptionalAdminPassword(adminUserId, adminPassword);

    const company = await prisma.companyProfile.findUnique({
      where: { id: companyProfileId },
      include: { user: { select: { id: true, email: true } } },
    });

    if (!company) {
      return response(res, 404, false, null, 'Empresa no encontrada.');
    }

    if (company.approvalStatus !== 'PENDING') {
      return response(
        res,
        400,
        false,
        null,
        `Solo se pueden rechazar empresas en estado PENDING. Estado actual: ${company.approvalStatus}.`,
      );
    }

    const { rejectedCompany, decision } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${companyProfileId} FOR UPDATE`;
      const current = await tx.companyProfile.findUnique({where:{id:companyProfileId}});
      if (!current || current.approvalStatus !== 'PENDING') throw Object.assign(new Error('La solicitud ya fue resuelta; recarga la bandeja.'), {statusCode:409});
      const updated = await tx.companyProfile.update({
        where: { id: companyProfileId },
        data: {
          approvalStatus: 'REJECTED',
          rejectionReason: cleanReason,
        },
      });

      await tx.user.update({
        where: { id: company.userId },
        data: {
          approvalStatus: 'REJECTED',
        },
      });

      const createdDecision = await recordApprovalDecision(tx, {
        eventType: 'EV_CO_01',
        targetType: 'COMPANY',
        status: 'REJECTED',
        reason: cleanReason,
        decidedById: adminUserId,
        companyProfileId: company.id,
        subjectUserId: company.userId,
        metadata: { companyName: company.companyName, nif: company.nif },
      });

      await enqueueNotification(tx, {
        eventKey: `EV_CO_01:${createdDecision.id}`,
        userId: company.userId,
        type: 'COMPANY_APPROVAL',
        message: `La solicitud de registro de "${company.companyName}" fue rechazada. Motivo: ${cleanReason}`,
        sendEmail: true, emailSubject: 'Resultado de solicitud | UAM Connect',
        metadata: { companyProfileId: company.id, decisionId: createdDecision.id, reason: cleanReason, securityPayload: encryptSecurityMail({templateId:'company-rejected',companyName:company.companyName,reason:cleanReason,text:`La solicitud de ${company.companyName} fue rechazada. Motivo: ${cleanReason}`}) },
      });

      return { rejectedCompany: updated, decision: createdDecision };
    });

    return response(
      res,
      200,
      true,
      {
        companyId: rejectedCompany.id,
        companyName: rejectedCompany.companyName,
        approvalStatus: rejectedCompany.approvalStatus,
        rejectionReason: rejectedCompany.rejectionReason,
        decisionId: decision.id,
      },
      'Empresa rechazada con motivo registrado (EV_CO_01).',
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message);
    }
    console.error('[adminController] rejectCompany:', error);
    return response(res, 500, false, null, 'Error interno al rechazar la empresa.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// D) Moderación y Versionado de Oportunidades (P7 — RF-04, RF-08, RN-03, RN-11, CA-04, EV_JOB_03, EV_JOB_04)
// ═════════════════════════════════════════════════════════════════════════════

const getPendingJobs = async (req, res) => {
  try {
    const jobs = await prisma.job.findMany({
      where: { status: 'PENDING_APPROVAL' },
      include: {
        companyProfile: {
          select: {
            id: true,
            companyName: true,
            location: true,
            officeAddress: true,
            sector: true,
          },
        },
        currentVersion: {
          select: { id: true, versionNumber: true, createdAt: true },
        },
        _count: {
          select: { versions: true, applications: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const submissions=await prisma.jobEvent.findMany({where:{jobId:{in:jobs.map(j=>j.id)},eventType:'EV_JOB_02'},orderBy:{createdAt:'desc'},select:{id:true,jobId:true}});
    const requests=new Map();for(const event of submissions)if(!requests.has(event.jobId))requests.set(event.jobId,event.id);
    return response(
      res,
      200,
      true,
      jobs.map(j=>({...j,reviewRequestEventId:requests.get(j.id)||null})),
      `Se encontraron ${jobs.length} oportunidad(es) pendiente(s) de revisión.`,
    );
  } catch (error) {
    console.error('[adminController] getPendingJobs:', error);
    return response(res, 500, false, null, 'Error interno al obtener oportunidades pendientes.');
  }
};

const listAllJobs = async (req, res) => {
  try {
    const status =
      typeof req.query?.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const opportunityType =
      typeof req.query?.opportunityType === 'string'
        ? req.query.opportunityType.trim().toUpperCase()
        : '';

    const where = {
      ...(status ? { status } : {}),
      ...(opportunityType && ['VACANCY', 'INTERNSHIP'].includes(opportunityType)
        ? { opportunityType }
        : {}),
    };

    const jobs = await prisma.job.findMany({
      where,
      include: {
        companyProfile: {
          select: {
            id: true,
            companyName: true,
            sector: true,
            location: true,
          },
        },
        currentVersion: {
          select: { id: true, versionNumber: true, createdAt: true },
        },
        _count: { select: { applications: true, versions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return response(res, 200, true, jobs, `Se encontraron ${jobs.length} oportunidad(es).`);
  } catch (error) {
    console.error('[adminController] listAllJobs:', error);
    return response(res, 500, false, null, 'Error interno al listar oportunidades.');
  }
};

/**
 * PATCH /api/admin/jobs/:jobId/status
 * Body: { status: "OPEN" | "REJECTED" | "ARCHIVED", reason?: string }
 *
 * Al aprobar (`OPEN`):
 *  1. Crea `ApprovalDecision` (`EV_JOB_03`, `APPROVED`) enlazada al último `EV_JOB_02`.
 *  2. Materializa una nueva fila inmutable `JobVersion` (`versionNumber = N + 1`) a partir del snapshot enviado a revisión.
 *  3. Actualiza `Job.currentVersionId`, `Job.status = 'OPEN'`, `Job.publishedAt`.
 *  4. Registra `EV_JOB_04` y encola notificación idempotente.
 */
const { lockOperatingCompany } = require('../services/companyOperationPolicy');
const updateJobStatus = async (req, res) => {
  try {
    const adminUserId = req.user.userId || req.user.id;
    const { jobId } = req.params;
    const status = String(req.body?.status || '').trim().toUpperCase();
    const reviewRequestEventId = String(req.body?.reviewRequestEventId || '').trim();
    if (status !== 'ARCHIVED' && !reviewRequestEventId) return response(res,400,false,null,'Debes indicar el envío que estás resolviendo.',{code:'REVIEW_REQUEST_REQUIRED'});
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    const ALLOWED_STATUSES = ['OPEN', 'REJECTED', 'ARCHIVED'];
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return response(
        res,
        400,
        false,
        null,
        `Estado inválido. Los valores permitidos son: ${ALLOWED_STATUSES.join(', ')}.`,
      );
    }

    if ((status === 'REJECTED' || status === 'ARCHIVED') && reason.length < 5) {
      return response(
        res,
        400,
        false,
        null,
        `Debes especificar un motivo obligatorio (reason de al menos 5 caracteres) al ${status === 'REJECTED' ? 'rechazar' : 'archivar'} una oportunidad (CA-04).`,
        { code: 'MISSING_MODERATION_REASON' },
      );
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        companyProfile: {
          select: {
            id: true,
            userId: true,
            companyName: true,
            approvalStatus: true,
          },
        },
      },
    });

    if (!job) {
      return response(res, 404, false, null, 'Oportunidad no encontrada.');
    }

    if (status === 'OPEN' || status === 'REJECTED') {
      if (job.status !== 'PENDING_APPROVAL') {
        return response(
          res,
          409,
          false,
          null,
          `Solo se pueden aprobar o rechazar oportunidades en estado PENDING_APPROVAL. Estado actual: ${job.status}.`,
        );
      }
      if (status === 'OPEN' && job.companyProfile?.approvalStatus !== 'APPROVED') {
        return response(
          res,
          409,
          false,
          null,
          'No se puede aprobar la oportunidad porque la empresa emisora aún no está aprobada (RN-02).',
        );
      }
    }

    const companyProfileId = job.companyProfileId;
    const result = await prisma.$transaction(async (tx) => {
      if (status === 'OPEN') await lockOperatingCompany(tx, companyProfileId);
      await tx.$queryRaw`SELECT id FROM "Job" WHERE id = ${jobId} FOR UPDATE`;
      const job=await tx.job.findUnique({where:{id:jobId},include:{companyProfile:true}});
      if(!job)throw Object.assign(new Error('Oportunidad no encontrada.'),{statusCode:404});
      if(status==='ARCHIVED'&&job.status!=='CLOSED')throw Object.assign(new Error('Solo una oportunidad cerrada puede archivarse.'),{statusCode:409});
      if(status!=='ARCHIVED'&&(job.status!=='PENDING_APPROVAL'||(status==='OPEN'&&job.companyProfile.approvalStatus!=='APPROVED')))throw Object.assign(new Error('La solicitud o empresa ya no permite esta decisión.'),{statusCode:409});
      // Buscar el último evento EV_JOB_02 (solicitud de revisión) para enlazar la decisión y extraer el snapshot inmutable
      const latestSubmitEvent = await tx.jobEvent.findFirst({
        where: { jobId, eventType: 'EV_JOB_02' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });

      if(status!=='ARCHIVED'&&(!latestSubmitEvent||latestSubmitEvent.id!==reviewRequestEventId||!latestSubmitEvent.metadata?.submittedSnapshot))throw Object.assign(new Error('El envío cambió o no conserva una copia válida; recarga la bandeja.'),{statusCode:409,code:'STALE_REVIEW_REQUEST'});
      if(status!=='ARCHIVED'&&await tx.approvalDecision.findUnique({where:{reviewRequestEventId}}))throw Object.assign(new Error('El envío ya fue resuelto.'),{statusCode:409});
      if (status === 'OPEN') {
        const decision = await recordApprovalDecision(tx, {
          eventType: 'EV_JOB_03',
          targetType: 'JOB',
          status: 'APPROVED',
          reason: reason || 'Oportunidad aprobada en revisión institucional.',
          decidedById: adminUserId,
          jobId: job.id,
          companyProfileId: job.companyProfile.id,
          reviewRequestEventId: latestSubmitEvent?.id || null,
        });

        const maxVerAgg = await tx.jobVersion.aggregate({
          where: { jobId: job.id },
          _max: { versionNumber: true },
        });
        const nextVersionNumber = (maxVerAgg._max.versionNumber || 0) + 1;

        const snap = latestSubmitEvent.metadata.submittedSnapshot;
        const required=['title','description','schedule','contactDetails','benefitsConditions'];
        if(required.some(k=>typeof snap[k]!=='string'||!snap[k].trim())||!Array.isArray(snap.targetCareers)||!snap.targetCareers.length)throw Object.assign(new Error('El contenido enviado está incompleto.'),{statusCode:409});
        if(snap.applicationDeadline&&new Date(snap.applicationDeadline)<=new Date())throw Object.assign(new Error('El plazo del envío ya venció.'),{statusCode:409});

        const now = new Date();
        const newVersion = await tx.jobVersion.create({
          data: {
            jobId: job.id,
            versionNumber: nextVersionNumber,
            approvedByUserId: adminUserId,
            title: snap.title,
            description: snap.description,
            requirements: snap.requirements || '',
            sector: snap.sector ?? null,
            location: snap.location ?? null,
            opportunityType: snap.opportunityType,
            modality: snap.modality,
            targetCareers: Array.isArray(snap.targetCareers)
              ? snap.targetCareers
              : job.targetCareers,
            schedule: snap.schedule,
            contactDetails: snap.contactDetails,
            benefitsConditions: String(
              snap.benefitsConditions,
            ),
            applicationDeadline: snap.applicationDeadline
              ? new Date(snap.applicationDeadline)
              : null,
            offersSalary: Boolean(snap.offersSalary),
            salaryMin: snap.salaryMin ?? null,
            salaryMax: snap.salaryMax ?? null,
            salaryRange: snap.salaryRange ?? null,
            slotsAvailable: snap.slotsAvailable,
            applicationLimit: snap.applicationLimit,
          },
        });

        const updatedJob = await tx.job.update({
          where: { id: job.id },
          data: {
            status: 'OPEN',
            reactivationReviewRequired: false,
            currentVersionId: newVersion.id,
            publishedAt: job.publishedAt || now,
          },
        });

        await require('../services/companyCommunity').notifyCompanyFollowers(tx, { job, version: newVersion, now });

        await recordJobEvent(tx, {
          jobId: job.id,
          eventType: 'EV_JOB_04',
          actorUserId: adminUserId,
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'OPEN',
          previousVersionId: job.currentVersionId,
          newVersionId: newVersion.id,
          reason: `Liberación de versión publicada v${nextVersionNumber}.`,
          metadata: {
            versionNumber: nextVersionNumber,
            approvalDecisionId: decision.id,
          },
        });

        await enqueueNotification(tx, {
          eventKey: `EV_JOB_04:${newVersion.id}`,
          userId: job.companyProfile.userId,
          type: 'VACANCY_STATUS',
          message: `Tu oportunidad "${updatedJob.title}" fue aprobada y publicada (Versión v${nextVersionNumber}).`,
          metadata: {
            jobId: job.id,
            jobVersionId: newVersion.id,
            versionNumber: nextVersionNumber,
            status: 'OPEN',
          },
        });

        return { updatedJob, newVersion, decision };
      }

      if (status === 'REJECTED') {
        const decision = await recordApprovalDecision(tx, {
          eventType: 'EV_JOB_03',
          targetType: 'JOB',
          status: 'REJECTED',
          reason,
          decidedById: adminUserId,
          jobId: job.id,
          companyProfileId: job.companyProfile.id,
          reviewRequestEventId: latestSubmitEvent?.id || null,
        });

        const updatedJob = await tx.job.update({
          where: { id: job.id },
          data: {
            status: 'REJECTED',
          },
        });

        await enqueueNotification(tx, {
          eventKey: `EV_JOB_03:${decision.id}`,
          userId: job.companyProfile.userId,
          type: 'VACANCY_STATUS',
          message: `Tu oportunidad "${updatedJob.title}" fue rechazada en moderación. Motivo: ${reason}`,
          metadata: {
            jobId: job.id,
            decisionId: decision.id,
            status: 'REJECTED',
            reason,
          },
        });

        return { updatedJob, newVersion: null, decision };
      }

      // ARCHIVED
      const updatedJob = await tx.job.update({
        where: { id: job.id },
        data: {
          status: 'ARCHIVED',
          archivedAt: new Date(),
        },
      });

      const archiveEvent = await recordJobEvent(tx, {
        jobId: job.id,
        eventType: 'EV_JOB_07',
        actorUserId: adminUserId,
        previousStatus: job.status,
        newStatus: 'ARCHIVED',
        previousVersionId: job.currentVersionId,
        newVersionId: job.currentVersionId,
        reason,
      });

      await enqueueNotification(tx, {
        eventKey: `EV_JOB_07:${archiveEvent.id}`,
        userId: job.companyProfile.userId,
        type: 'VACANCY_STATUS',
        message: `Tu oportunidad "${updatedJob.title}" fue archivada administrativamente. Motivo: ${reason}`,
        metadata: {
          jobId: job.id,
          status: 'ARCHIVED',
          reason,
        },
      });

      return { updatedJob, newVersion: null, decision: null };
    });

    return response(
      res,
      200,
      true,
      {
        ...result.updatedJob,
        versionNumber: result.newVersion?.versionNumber || undefined,
        decisionId: result.decision?.id || undefined,
      },
      status === 'OPEN'
        ? `Oportunidad aprobada y publicada como versión v${result.newVersion.versionNumber} (EV_JOB_03 + EV_JOB_04).`
        : status === 'REJECTED'
          ? 'Oportunidad rechazada con observaciones registradas (EV_JOB_03).'
          : 'Oportunidad archivada exitosamente (EV_JOB_07).',
    );
  } catch (error) {
    console.error('[adminController] updateJobStatus:', error);
    return response(res,error.statusCode||(error.code==='P2002'?409:500),false,null,error.statusCode?error.message:'No se pudo confirmar la decisión.',{code:error.code});
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// E) getActiveCompanies
// ═════════════════════════════════════════════════════════════════════════════
const getActiveCompanies = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 10);
    const skip = (page - 1) * limit;

    const [companies, total] = await Promise.all([
      prisma.companyProfile.findMany({
        where: { approvalStatus: 'APPROVED' },
        include: {
          user: { select: { email: true, createdAt: true } },
          _count: { select: { jobs: true } },
        },
        orderBy: { companyName: 'asc' },
        skip,
        take: limit,
      }),
      prisma.companyProfile.count({ where: { approvalStatus: 'APPROVED' } }),
    ]);

    const enriched = await Promise.all(
      companies.map(async (company) => {
        const [openJobs, pendingJobs, closedJobs] = await Promise.all([
          prisma.job.count({ where: { companyProfileId: company.id, status: 'OPEN' } }),
          prisma.job.count({ where: { companyProfileId: company.id, status: 'PENDING_APPROVAL' } }),
          prisma.job.count({ where: { companyProfileId: company.id, status: 'CLOSED' } }),
        ]);

        return {
          ...company,
          jobStats: {
            total: company._count.jobs,
            open: openJobs,
            pending: pendingJobs,
            closed: closedJobs,
          },
        };
      }),
    );

    return response(
      res,
      200,
      true,
      {
        companies: enriched,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      `Se encontraron ${total} empresa(s) activa(s).`,
    );
  } catch (error) {
    console.error('[adminController] getActiveCompanies:', error);
    return response(res, 500, false, null, 'Error interno al obtener empresas activas.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// F) Reportes Operativos P8 (RF-10, Tabla 9, CA-10, RN-14, CP-16)
// ═════════════════════════════════════════════════════════════════════════════

const calculateMedian = (numbers) => {
  if (!Array.isArray(numbers) || numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 !== 0
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  return Number(value.toFixed(2));
};

/**
 * Construye los 6 grupos de indicadores operativos de P8 (Tabla 9 de la tesis)
 * usando exactamente los mismos filtros para la vista en pantalla y las exportaciones (.xlsx / .pdf).
 */
const buildOperationalReportData = async (query = {}) => {
  const canonicalCompanyId = readCompanyProfileId(query.companyProfileId);
  const legacyCompanyId = readCompanyProfileId(query.companyId);
  if (canonicalCompanyId && legacyCompanyId && canonicalCompanyId !== legacyCompanyId) {
    throw invalidFilter('Los filtros de empresa deben identificar la misma empresa.');
  }
  const companyProfileId = canonicalCompanyId || legacyCompanyId;
  const startDate = query.startDate ? new Date(`${query.startDate}T00:00:00.000-06:00`) : null;
  const endDate = query.endDate ? new Date(`${query.endDate}T23:59:59.999-06:00`) : null;
  const career = typeof query.career === 'string' && query.career.trim() ? query.career.trim() : null;
  const modality =
    typeof query.modality === 'string' && ['ON_SITE', 'HYBRID', 'REMOTE'].includes(query.modality.toUpperCase())
      ? query.modality.toUpperCase()
      : null;
  const opportunityType =
    typeof query.opportunityType === 'string' && ['VACANCY', 'INTERNSHIP'].includes(query.opportunityType.toUpperCase())
      ? query.opportunityType.toUpperCase()
      : null;

  const dateFilter =
    startDate || endDate
      ? {
          ...(startDate && !Number.isNaN(startDate.getTime()) ? { gte: startDate } : {}),
          ...(endDate && !Number.isNaN(endDate.getTime()) ? { lte: endDate } : {}),
        }
      : null;

  const jobWhere = {
    ...(companyProfileId ? { companyProfileId } : {}),
    ...(career ? { targetCareers: { has: career } } : {}),
    ...(modality ? { modality } : {}),
    ...(opportunityType ? { opportunityType } : {}),
  };
  const datedJobWhere = { ...jobWhere, ...(dateFilter ? { createdAt: dateFilter } : {}) };

  const [allMatchingJobs, allCompanies, matchingApplications] = await prisma.$transaction([
    prisma.job.findMany({
      where: datedJobWhere,
      include: {
        versions: { select: { id: true, versionNumber: true } },
        _count: { select: { applications: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.companyProfile.findMany({
      where: {
        ...(companyProfileId ? { id: companyProfileId } : {}),
        ...(dateFilter ? { user: { is: { createdAt: dateFilter } } } : {}),
      },
      include: {
        jobs: {
          ...(companyProfileId ? { where: datedJobWhere } : {}),
          select: { id: true, currentVersionId: true, publishedAt: true, status: true },
        },
      },
    }),
    prisma.application.findMany({
      where: {
        ...(dateFilter ? { appliedAt: dateFilter } : {}),
        job: jobWhere,
      },
      include: {
        job: {
          select: { id: true, title: true, opportunityType: true, targetCareers: true },
        },
        events: {
          where: { eventType: 'EV_APP_02' },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  ], { isolationLevel: 'RepeatableRead' });

  // 1. Oportunidades publicadas (CA-10: cuenta distinta por jobId con al menos 1 versión publicada, sin doble conteo por versiones)
  const publishedDistinctJobs = allMatchingJobs.filter(
    (j) => j.currentVersionId !== null || j.publishedAt !== null || j.versions.length > 0 || ['OPEN', 'PAUSED', 'CLOSED', 'ARCHIVED'].includes(j.status),
  );

  const byStatus = {
    OPEN: 0,
    PAUSED: 0,
    CLOSED: 0,
    ARCHIVED: 0,
    PENDING_APPROVAL: 0,
    REJECTED: 0,
    DRAFT: 0,
  };
  for (const job of allMatchingJobs) {
    byStatus[job.status] = (byStatus[job.status] || 0) + 1;
  }

  const publishedOpportunities = {
    totalDistinctJobs: publishedDistinctJobs.length,
    byType: {
      VACANCY: publishedDistinctJobs.filter((j) => j.opportunityType === 'VACANCY').length,
      INTERNSHIP: publishedDistinctJobs.filter((j) => j.opportunityType === 'INTERNSHIP').length,
    },
    byStatus,
  };

  // 2. Postulaciones registradas (intentos totales vs participantes únicos)
  const appByStatus = {
    PENDING: 0,
    REVIEWING: 0,
    ACCEPTED: 0,
    REJECTED: 0,
    WITHDRAWN: 0,
  };
  for (const app of matchingApplications) {
    appByStatus[app.status] = (appByStatus[app.status] || 0) + 1;
  }
  const uniqueParticipants = new Set(matchingApplications.map((a) => a.userId)).size;

  const applications = {
    totalAttempts: matchingApplications.length,
    uniqueParticipants,
    byStatus: appByStatus,
  };

  // 3. Oportunidades por carrera o perfil objetivo
  const careerMap = new Map();
  for (const job of publishedDistinctJobs) {
    const careers = Array.isArray(job.targetCareers) && job.targetCareers.length > 0
      ? job.targetCareers
      : ['Sin especificar'];
    for (const c of careers) {
      if (!careerMap.has(c)) {
        careerMap.set(c, { career: c, opportunitiesCount: 0, applicationsCount: 0 });
      }
      careerMap.get(c).opportunitiesCount += 1;
    }
  }
  for (const app of matchingApplications) {
    const careers = Array.isArray(app.job?.targetCareers) && app.job.targetCareers.length > 0
      ? app.job.targetCareers
      : ['Sin especificar'];
    for (const c of careers) {
      if (!careerMap.has(c)) {
        careerMap.set(c, { career: c, opportunitiesCount: 0, applicationsCount: 0 });
      }
      careerMap.get(c).applicationsCount += 1;
    }
  }
  const opportunitiesByCareer = Array.from(careerMap.values()).sort(
    (a, b) => b.opportunitiesCount - a.opportunitiesCount,
  );

  // 4. Empresas registradas y activas
  const companyActivity = {
    registered: allCompanies.length,
    approved: allCompanies.filter((c) => c.approvalStatus === 'APPROVED').length,
    rejected: allCompanies.filter((c) => c.approvalStatus === 'REJECTED').length,
    pending: allCompanies.filter((c) => c.approvalStatus === 'PENDING').length,
    withPublishedOpportunities: allCompanies.filter((c) =>
      c.jobs.some((j) => j.currentVersionId !== null || j.publishedAt !== null || ['OPEN', 'PAUSED', 'CLOSED'].includes(j.status)),
    ).length,
  };

  // 5. Participantes seleccionados en plataforma (RN-14: usuarios únicos con ACCEPTED)
  const acceptedApps = matchingApplications.filter((a) => a.status === 'ACCEPTED');
  const selectedUsersAll = new Set(acceptedApps.map((a) => a.userId));
  const selectedUsersVacancy = new Set(
    acceptedApps.filter((a) => a.job?.opportunityType === 'VACANCY').map((a) => a.userId),
  );
  const selectedUsersInternship = new Set(
    acceptedApps.filter((a) => a.job?.opportunityType === 'INTERNSHIP').map((a) => a.userId),
  );

  const selectedParticipants = {
    uniqueSelectedUsers: selectedUsersAll.size,
    totalAcceptedApplications: acceptedApps.length,
    byOpportunityType: {
      VACANCY: selectedUsersVacancy.size,
      INTERNSHIP: selectedUsersInternship.size,
    },
    scopeDisclaimer:
      'RN-14: Refleja participantes seleccionados (ACCEPTED) dentro de la plataforma; no constituye confirmación de contratación laboral efectiva.',
  };

  // 6. Tiempos de respuesta del proceso (horas hasta primera revisión y hasta decisión final)
  const hoursToFirstReview = [];
  const hoursToDecision = [];

  for (const app of matchingApplications) {
    const appliedMs = new Date(app.appliedAt).getTime();
    const firstReviewEv = app.events.find((e) => e.toStatus === 'REVIEWING');
    if (firstReviewEv) {
      const diffHours = Math.max(0, (new Date(firstReviewEv.createdAt).getTime() - appliedMs) / 3600000);
      hoursToFirstReview.push(diffHours);
    }
    const decisionEv = app.events.find((e) => ['ACCEPTED', 'REJECTED'].includes(e.toStatus));
    if (decisionEv) {
      const diffHours = Math.max(0, (new Date(decisionEv.createdAt).getTime() - appliedMs) / 3600000);
      hoursToDecision.push(diffHours);
    }
  }

  const responseTimes = {
    medianHoursToFirstReview: calculateMedian(hoursToFirstReview),
    medianHoursToDecision: calculateMedian(hoursToDecision),
    sampleSizeReviews: hoursToFirstReview.length,
    sampleSizeDecisions: hoursToDecision.length,
  };

  return {
    timezone: 'America/Managua',
    generatedAt: new Date().toISOString(),
    filters: {
      startDate: query.startDate || null,
      endDate: query.endDate || null,
      career,
      modality,
      opportunityType,
      companyProfileId,
    },
    publishedOpportunities,
    applications,
    opportunitiesByCareer,
    companyActivity,
    selectedParticipants,
    responseTimes,
  };
};

/**
 * GET /api/admin/reports
 */
const getReports = async (req, res) => {
  const institutional = req.query?.section === internshipReport.section;
  try {
    const reportData = institutional
      ? await internshipReport.buildReport(prisma, req.query)
      : await buildOperationalReportData(req.query || {});
    return response(
      res,
      200,
      true,
      reportData,
      institutional ? 'Reporte de pasantías y contratación generado.' : 'Reporte operativo P8 generado exitosamente.',
    );
  } catch (error) {
    if (error.statusCode === 400) return response(res, 400, false, null, error.message);
    if (institutional) {
      if (error.statusCode === 404) return response(res, 404, false, null, error.message);
      logFailure('[adminController] internshipReport', error);
      return response(res, 500, false, null, 'Error interno al obtener el reporte de pasantías.');
    }
    console.error('[adminController] getReports:', error);
    return response(res, 500, false, null, 'Error interno al obtener los indicadores operativos.');
  }
};

/**
 * Genera un documento PDF estándar (`%PDF-1.4`) en memoria con los 6 grupos de indicadores de P8.
 */
/**
 * GET /api/admin/reports/export?format=xlsx|pdf
 * Exporta los 6 grupos de indicadores de P8 en formato `.xlsx` o `.pdf` conservando exactamente
 * los mismos filtros y totales que la vista en pantalla (CA-10, CP-16).
 */
const exportReports = async (req, res) => {
  const institutional = req.query?.section === internshipReport.section;
  try {
    const format = String(req.query?.format || 'xlsx').trim().toLowerCase();
    if (!['xlsx', 'pdf'].includes(format)) {
      return response(res, 400, false, null, 'Formato inválido. Usa format=xlsx o format=pdf.');
    }

    const reportData = institutional
      ? await internshipReport.buildReport(prisma, req.query)
      : await buildOperationalReportData(req.query || {});
    const dateStamp = new Date().toISOString().split('T')[0];
    const filename = `${institutional ? 'reporte_pasantias_uam' : 'reporte_operativo_uam'}_${dateStamp}.${format}`;

    if (format === 'pdf') {
      const pdfBuffer = await buildPdfReportBuffer(reportData);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      return res.status(200).end(pdfBuffer);
    }

    const buffer = await buildXlsxReportBuffer(reportData);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    return res.status(200).end(buffer);
  } catch (error) {
    if (error.statusCode === 400) return response(res, 400, false, null, error.message);
    if (institutional) {
      if (error.statusCode === 404) return response(res, 404, false, null, error.message);
      logFailure('[adminController] exportInternshipReport', error);
      return response(res, 500, false, null, 'Error interno al exportar el reporte de pasantías.');
    }
    console.error('[adminController] exportReports:', error);
    return response(res, 500, false, null, 'Error interno al exportar el reporte.');
  }
};

// Alias de compatibilidad para GET /api/admin/reports/jobs
const generateReport = exportReports;

// ═════════════════════════════════════════════════════════════════════════════
// G) Bitácora de Auditoría y Configuración del Sistema
// ═════════════════════════════════════════════════════════════════════════════

const getAuditLogs = async (req, res) => {
  try {
    const eventType =
      typeof req.query?.eventType === 'string' && req.query.eventType.trim()
        ? req.query.eventType.trim().toUpperCase()
        : null;
    const entity =
      typeof req.query?.entity === 'string' && req.query.entity.trim()
        ? req.query.entity.trim()
        : null;

    const rawLogs = await prisma.activityLog.findMany({
      where: {
        ...(eventType ? { eventType } : {}),
        ...(entity ? { entityName: { contains: entity, mode: 'insensitive' } } : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    const logs = rawLogs.map((item) => {
      let metadata = null;
      if (item.details) {
        try {
          metadata = JSON.parse(item.details);
        } catch {
          metadata = { raw: item.details };
        }
      }
      return {
        ...item,
        action: item.actionType,
        entity: item.entityName,
        metadata,
      };
    });

    return response(
      res,
      200,
      true,
      logs,
      `Se encontraron ${logs.length} evento(s) en la bitácora de auditoría.`,
    );
  } catch (error) {
    console.error('[adminController] getAuditLogs:', error);
    return response(res, 500, false, null, 'Error interno al obtener la bitácora de auditoría.');
  }
};

const DEFAULT_OPERATIONAL_SETTINGS = {
  id: 'default',
  allowCompanyRegistrations: true,
  requireJobApproval: true,
  maintenanceMode: false,
  maxCvSizeMb: 5,
  staleJobDays: 30,
  weeklyDigestEnabled: true,
  supportEmail: 'pasantias@uamv.edu.ni',
};

const parseOperationalSettingsRow = (row) => {
  if (!row || !row.value) return { ...DEFAULT_OPERATIONAL_SETTINGS };
  try {
    const parsed = JSON.parse(row.value);
    return {
      ...DEFAULT_OPERATIONAL_SETTINGS,
      ...parsed,
      id: 'default',
      updatedAt: row.updatedAt,
    };
  } catch {
    return { ...DEFAULT_OPERATIONAL_SETTINGS };
  }
};

const getSettings = async (req, res) => {
  try {
    let row = await prisma.systemSetting.findUnique({
      where: { key: 'operational_config' },
    });
    if (!row) {
      row = await prisma.systemSetting.create({
        data: {
          key: 'operational_config',
          value: JSON.stringify(DEFAULT_OPERATIONAL_SETTINGS),
        },
      });
    }
    return response(
      res,
      200,
      true,
      parseOperationalSettingsRow(row),
      'Configuración del sistema obtenida exitosamente.',
    );
  } catch (error) {
    console.error('[adminController] getSettings:', error);
    return response(res, 500, false, null, 'Error interno al obtener la configuración.');
  }
};

const updateSettings = async (req, res) => {
  try {
    const adminUserId = req.user?.userId || req.user?.id || null;
    const {
      allowCompanyRegistrations,
      requireJobApproval,
      maintenanceMode,
      maxCvSizeMb,
      staleJobDays,
      weeklyDigestEnabled,
      supportEmail,
    } = req.body || {};

    if ((staleJobDays !== undefined && (!Number.isInteger(Number(staleJobDays)) || Number(staleJobDays) < 7 || Number(staleJobDays) > 180)) ||
        (weeklyDigestEnabled !== undefined && typeof weeklyDigestEnabled !== 'boolean')) {
      return response(res, 400, false, null, 'Elige entre 7 y 180 días y una opción válida para el resumen semanal.');
    }

    const existingRow = await prisma.systemSetting.findUnique({
      where: { key: 'operational_config' },
    });
    const current = parseOperationalSettingsRow(existingRow);

    const nextSettings = {
      ...current,
      ...(typeof allowCompanyRegistrations === 'boolean' ? { allowCompanyRegistrations } : {}),
      ...(typeof requireJobApproval === 'boolean' ? { requireJobApproval } : {}),
      ...(typeof maintenanceMode === 'boolean' ? { maintenanceMode } : {}),
      ...(Number.isInteger(Number(maxCvSizeMb)) ? { maxCvSizeMb: Number(maxCvSizeMb) } : {}),
      ...(Number.isInteger(Number(staleJobDays)) ? { staleJobDays: Number(staleJobDays) } : {}),
      ...(typeof weeklyDigestEnabled === 'boolean' ? { weeklyDigestEnabled } : {}),
      ...(typeof supportEmail === 'string' && supportEmail.trim()
        ? { supportEmail: supportEmail.trim() }
        : {}),
    };

    const row = await prisma.systemSetting.upsert({
      where: { key: 'operational_config' },
      update: {
        value: JSON.stringify(nextSettings),
        updatedByUserId: adminUserId,
      },
      create: {
        key: 'operational_config',
        value: JSON.stringify(nextSettings),
        updatedByUserId: adminUserId,
      },
    });

    return response(
      res,
      200,
      true,
      parseOperationalSettingsRow(row),
      'Configuración del sistema actualizada exitosamente.',
    );
  } catch (error) {
    console.error('[adminController] updateSettings:', error);
    return response(res, 500, false, null, 'Error interno al actualizar la configuración.');
  }
};

const triggerPeriodicAlerts = async (req, res) => {
  try {
    const summary = await runPeriodicAlerts();
    return response(res, 200, true, summary, 'Alertas periódicas ejecutadas correctamente.');
  } catch (error) {
    console.error('[adminController] triggerPeriodicAlerts:', error);
    return response(res, 500, false, null, 'Error interno al ejecutar alertas periódicas.');
  }
};

module.exports = {
  getDashboardStats,
  importInstitutionalRecords,
  listInstitutionalRecords,
  listParticipants,
  deactivateParticipant,
  verifyStudent,
  decideAlumni,
  approveAlumniBatch,
  getPendingCompanies,
  listAllCompanies,
  approveCompany,
  rejectCompany,
  getPendingJobs,
  listAllJobs,
  updateJobStatus,
  getActiveCompanies,
  getReports,
  exportReports,
  generateReport,
  getAuditLogs,
  getSettings,
  updateSettings,
  triggerPeriodicAlerts,
  buildOperationalReportData,
};
