const prisma = require('../config/prisma');
const { logFailure } = require('../utils/logFailure');
const {
  enhanceJobDescription,
  extractSuggestedTags,
  formatJobDescriptionPresentation,
  AiServiceError,
} = require('../services/aiService');
const {
  createVacancyForCompany,
  VacancyServiceError,
} = require('../services/vacancyService');
const {
  updateMyJobStatus,
  getJobApplications,
} = require('./companyController');
const { toggleSavedJob } = require('./participantController');

const createJob = async (req, res) => {
  try {
    if (req.user.role !== 'COMPANY') {
      return res.status(403).json({ error: 'Acceso denegado: Solo empresas pueden crear vacantes.' });
    }

    const userId = req.user.userId || req.user.id;
    const { job } = await createVacancyForCompany({
      userId,
      payload: req.body,
    });

    res.status(201).json({ message: 'Vacante creada exitosamente y pendiente de aprobacion.', job });
  } catch (error) {
    if (error instanceof VacancyServiceError || error.code === 'COMPANY_SUSPENDED') {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Create job error:', error);
    res.status(500).json({ error: 'Error interno del servidor.' });
  }
};

const enhanceDescription = async (req, res) => {
  try {
    if (req.user.role !== 'COMPANY') {
      return res.status(403).json({ error: 'Acceso denegado: Solo empresas pueden mejorar descripciones.' });
    }

    const { text } = req.body;
    const enhancement = await enhanceJobDescription(text);

    return res.status(200).json({
      message: 'Descripcion mejorada exitosamente.',
      enhancedDescription: enhancement.enhancedDescription,
      suggestedTags: enhancement.suggestedTags,
    });
  } catch (error) {
    if (error instanceof AiServiceError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    logFailure('[jobController] enhanceDescription', error);
    return res.status(500).json({ error: 'Error interno al mejorar la descripcion.' });
  }
};

const extractRequirements = async (req, res) => {
  try {
    if (req.user.role !== 'COMPANY') {
      return res.status(403).json({ error: 'Acceso denegado: Solo empresas pueden extraer requisitos.' });
    }

    const { text } = req.body;
    const suggestedTags = await extractSuggestedTags(text);

    return res.status(200).json({
      message: 'Requisitos sugeridos exitosamente.',
      suggestedTags,
    });
  } catch (error) {
    if (error instanceof AiServiceError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    logFailure('[jobController] extractRequirements', error);
    return res.status(500).json({ error: 'Error interno al extraer requisitos.' });
  }
};

const formatDescription = async (req, res) => {
  try {
    if (req.user.role !== 'COMPANY') {
      return res.status(403).json({ error: 'Acceso denegado: Solo empresas pueden formatear descripciones.' });
    }

    const { text } = req.body;
    const formattedDescription = await formatJobDescriptionPresentation(text);

    return res.status(200).json({
      message: 'Descripcion formateada exitosamente.',
      formattedDescription,
    });
  } catch (error) {
    if (error instanceof AiServiceError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    logFailure('[jobController] formatDescription', error);
    return res.status(500).json({ error: 'Error interno al formatear la descripcion.' });
  }
};

const { publicJobWhere } = require('../services/companyOperationPolicy');
const listJobs = async (req, res) => {
  try {
    const { title, location, salary, opportunityType, modality, minSalary, maxSalary } = req.query;

    const andFilters = [publicJobWhere];

    if (title) {
      andFilters.push({ title: { contains: title, mode: 'insensitive' } });
    }

    if (location) {
      andFilters.push({
        OR: [
          { location: { contains: location, mode: 'insensitive' } },
          { companyProfile: { location: { contains: location, mode: 'insensitive' } } },
        ],
      });
    }

    if (salary) {
      andFilters.push({ salaryRange: { contains: salary, mode: 'insensitive' } });
    }

    if (opportunityType && ['VACANCY', 'INTERNSHIP'].includes(String(opportunityType).toUpperCase())) {
      andFilters.push({
        opportunityType: String(opportunityType).toUpperCase(),
      });
    }

    if (modality) {
      andFilters.push({ modality: String(modality).toUpperCase() });
    }

    const parsedMinSalary = Number.parseInt(minSalary, 10);
    if (Number.isInteger(parsedMinSalary)) {
      andFilters.push({ salaryMax: { gte: parsedMinSalary } });
    }

    const parsedMaxSalary = Number.parseInt(maxSalary, 10);
    if (Number.isInteger(parsedMaxSalary)) {
      andFilters.push({ salaryMin: { lte: parsedMaxSalary } });
    }

    const whereClause = { AND: andFilters };

    const jobs = await prisma.job.findMany({
      where: whereClause,
      include: {
        companyProfile: {
          select: { id: true, companyName: true, sector: true, location: true, description: true },
        },
        currentVersion: true,
      },
    });

    res.status(200).json(jobs);
  } catch (error) {
    console.error('List jobs error:', error);
    res.status(500).json({ error: 'Error interno del servidor.' });
  }
};

const getJobApplicants = async (req, res) => {
  req.params.jobId = req.params.id || req.params.jobId;
  return getJobApplications(req, res);
};

const updateJobStatus = async (req, res) => {
  req.params.jobId = req.params.id || req.params.jobId;
  return updateMyJobStatus(req, res);
};

const toggleSaveJob = async (req, res) => {
  return toggleSavedJob(req, res);
};

module.exports = {
  createJob,
  enhanceDescription,
  extractRequirements,
  formatDescription,
  listJobs,
  getJobApplicants,
  updateJobStatus,
  toggleSaveJob,
};
