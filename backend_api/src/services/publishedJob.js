"use strict";
const { isPublicJob } = require('./companyOperationPolicy');
const readPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const buildCapacitySnapshot = ({
  job,
  totalApplications = 0,
  acceptedApplications = 0,
}) => {
  const slotsAvailable = readPositiveInt(job?.slotsAvailable, 1);
  const applicationLimit = Math.max(
    slotsAvailable,
    readPositiveInt(job?.applicationLimit, Math.max(25, slotsAvailable * 10)),
  );
  const availableSlots = Math.max(0, slotsAvailable - acceptedApplications);
  const remainingApplicationSlots = Math.max(
    0,
    applicationLimit - totalApplications,
  );
  const deadlinePassed =
    job?.applicationDeadline && new Date(job.applicationDeadline) <= new Date();

  const capacityStatus =
    availableSlots <= 0
      ? "FILLED"
      : remainingApplicationSlots <= 0
        ? "APPLICATION_LIMIT_REACHED"
        : deadlinePassed
          ? "DEADLINE_EXPIRED"
          : "ACCEPTING";

  return {
    slotsAvailable,
    applicationLimit,
    acceptedApplications,
    availableSlots,
    remainingApplicationSlots,
    capacityStatus,
    isAcceptingApplications:
      isPublicJob(job) && capacityStatus === "ACCEPTING",
  };
};

/**
 * Superpone el snapshot inmutable de `currentVersion` para garantizar que los participantes
 * siempre visualicen la versión publicada vigente (RF-04, RN-11).
 */
const overlayCurrentVersion = (job) => {
  const v = job.currentVersion;
  if (!v) {
    return {
      ...job,
      jobVersionId: job.currentVersionId || null,
      versionNumber: 1,
    };
  }

  return {
    ...job,
    title: v.title,
    description: v.description,
    requirements: v.requirements,
    sector: v.sector,
    location: v.location,
    opportunityType: v.opportunityType,
    modality: v.modality,
    targetCareers: v.targetCareers,
    schedule: v.schedule,
    contactDetails: v.contactDetails,
    benefitsConditions: v.benefitsConditions,
    applicationDeadline: v.applicationDeadline,
    offersSalary: v.offersSalary,
    salaryMin: v.salaryMin,
    salaryMax: v.salaryMax,
    salaryRange: v.salaryRange,
    slotsAvailable: v.slotsAvailable,
    applicationLimit: v.applicationLimit,
    jobVersionId: v.id,
    versionNumber: v.versionNumber,
  };
};

const enrichJobCapacity = (job) => {
  const overlaid = overlayCurrentVersion(job);
  const { applications, _count, currentVersion, ...safeJob } = overlaid;
  const activeApplications = Array.isArray(applications)
    ? applications.filter((app) => app.status !== "WITHDRAWN").length
    : (_count?.applications ?? 0);
  const acceptedApplications = Array.isArray(applications)
    ? applications.filter((app) => app.status === "ACCEPTED").length
    : 0;

  return {
    ...safeJob,
    _count,
    capacity: buildCapacitySnapshot({
      job: safeJob,
      totalApplications: activeApplications,
      acceptedApplications,
    }),
  };
};

module.exports = {
  overlayCurrentVersion,
  buildCapacitySnapshot,
  enrichJobCapacity,
};
