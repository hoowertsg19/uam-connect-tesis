const {
  applyToJob: participantApplyToJob,
  getMyApplications: participantGetMyApplications,
} = require('./participantController');
const {
  updateApplicationStatus: companyUpdateApplicationStatus,
} = require('./companyController');
const prisma = require('../config/prisma');
const { applicationHistory, historicalDocument } = require('../services/applicationHistoryService');
const { sendCvReference } = require('../utils/cvStorage');

const getApplicationHistory = async (req, res) => {
  try {
    const data = await applicationHistory(prisma, req.params.applicationId, req.user);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json({ success: true, data, message: 'Historial de la postulación.' });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, data: null, message: error.statusCode ? error.message : 'No se pudo consultar el historial.', code: error.code });
  }
};

const downloadApplicationDocument = async (req, res) => {
  try {
    const document = await historicalDocument(prisma, req.params.applicationId, req.params.documentId, req.user);
    return sendCvReference(res, document.storageKey, document);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, data: null, message: error.statusCode ? error.message : 'No se pudo descargar el documento.', code: error.code });
  }
};

const applyToJob = async (req, res) => {
  req.params.jobId = req.params.jobId || req.body?.jobId;
  return participantApplyToJob(req, res);
};

const getMyApplications = async (req, res) => {
  return participantGetMyApplications(req, res);
};

const updateApplicationStatus = async (req, res) => {
  return companyUpdateApplicationStatus(req, res);
};

module.exports = {
  applyToJob,
  getMyApplications,
  updateApplicationStatus,
  getApplicationHistory,
  downloadApplicationDocument,
};
