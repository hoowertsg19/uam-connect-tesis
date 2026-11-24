'use strict';
const { cvMetadataSelect, publicCvDocument } = require('../utils/cvFormats');
const { domainError } = require('./applicationIntegrityService');

async function authorizedApplication(db, applicationId, actor) {
  const application = await db.application.findUnique({
    where: { id: applicationId },
    include: { jobVersion: true, job: { include: { companyProfile: { select: { userId: true } } } }, events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
  });
  const userId = actor.userId || actor.id;
  const allowed = application && (actor.role === 'ADMIN' ||
    (['STUDENT', 'ALUMNI'].includes(actor.role) && application.userId === userId) ||
    (actor.role === 'COMPANY' && application.job.companyProfile.userId === userId));
  if (!allowed) throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
  return application;
}

function referencedDocuments(application) {
  return [...new Set([application.cvDocumentId, ...application.events.flatMap((event) => [event.previousCvDocumentId, event.newCvDocumentId])].filter(Boolean))];
}

const actorName = (user) => {
  const profile = user.studentProfile || user.adminProfile;
  return (profile && [profile.firstName, profile.lastName].filter(Boolean).join(' ')) ||
    user.companyProfile?.companyName || user.companyProfile?.contactName || 'Usuario';
};

async function applicationHistory(db, applicationId, actor) {
  const application = await authorizedApplication(db, applicationId, actor);
  const actorIds = [...new Set(application.events.map((event) => event.actorUserId).filter(Boolean))];
  const [users, documents] = await Promise.all([
    db.user.findMany({ where: { id: { in: actorIds } }, include: { studentProfile: true, companyProfile: true, adminProfile: true } }),
    db.cvDocument.findMany({ where: { id: { in: referencedDocuments(application) }, userId: application.userId }, select: cvMetadataSelect }),
  ]);
  const actors = new Map(users.map((user) => [user.id, { id: user.id, name: actorName(user), role: user.role }]));
  return {
    applicationId: application.id, jobVersion: application.jobVersion,
    events: application.events.map((event) => ({
      id: event.id, eventType: event.eventType,
      actor: actors.get(event.actorUserId) || { id: event.actorUserId, name: 'Sistema', role: 'SYSTEM' },
      createdAt: event.createdAt, fromStatus: event.fromStatus, toStatus: event.toStatus,
      ...(typeof event.metadata?.reason === 'string' ? { reason: event.metadata.reason } : {}),
      ...(event.previousCvDocumentId ? { previousCvDocumentId: event.previousCvDocumentId } : {}),
      ...(event.newCvDocumentId ? { newCvDocumentId: event.newCvDocumentId } : {}),
    })),
    documents: documents.map(publicCvDocument),
  };
}

async function historicalDocument(db, applicationId, documentId, actor) {
  const application = await authorizedApplication(db, applicationId, actor);
  if (!referencedDocuments(application).includes(documentId)) throw domainError('Documento no encontrado.', 404, 'CV_DOCUMENT_NOT_FOUND');
  const document = await db.cvDocument.findFirst({ where: { id: documentId, userId: application.userId } });
  if (!document) throw domainError('Documento no encontrado.', 404, 'CV_DOCUMENT_NOT_FOUND');
  return document;
}

module.exports = { applicationHistory, historicalDocument };
