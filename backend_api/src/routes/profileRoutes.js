const express = require('express');
const router = express.Router();
const {
  getStudentProfile,
  updateStudentProfile,
  uploadStudentProfilePicture,
  getStudentProfilePicture,
  uploadStudentCv,
  downloadStudentCv,
  deleteStudentCv,
  createStudentExperienceProject,
  updateStudentExperienceProject,
  deleteStudentExperienceProject,
  markStudentProfileCompletionAnimationShown,
} = require('../controllers/profileController');
const { verifyToken, requireParticipant } = require('../middlewares/authMiddleware');
const { getAcademicEnrollments } = require('../controllers/academicEnrollmentsController');
const { listGradeConsents, changeGradeConsent } = require('../controllers/academicGradeController');
const { uploadImage, uploadCv, handleUploadError } = require('../middlewares/uploadMiddleware');

router.use(verifyToken);
router.get('/photos/:userId/:version', getStudentProfilePicture);
router.use(requireParticipant);

router.get('/student', getStudentProfile);
const schedule = require('../controllers/participantScheduleController');
router.get('/student/schedule', schedule.read);
router.post('/student/schedule/classes', schedule.createClass);
router.patch('/student/schedule/classes/:blockId', schedule.updateClass);
router.delete('/student/schedule/classes/:blockId', schedule.deleteClass);
router.get('/student/schedule/availability', schedule.availability);
router.put('/student/schedule/availability', schedule.updateAvailability);
router.put('/student/schedule/document', uploadCv.single('file', { pdfOnly: true }), handleUploadError, schedule.uploadDocument);
router.get('/student/schedule/document/download', schedule.downloadDocument);
router.delete('/student/schedule/document', schedule.deleteDocument);
const scheduleImport = require('../controllers/scheduleExtractionController');
router.get('/student/schedule/import', scheduleImport.status);
router.post('/student/schedule/import/analyze', ...scheduleImport.analyze);
router.post('/student/schedule/import/review', scheduleImport.review);
router.post('/student/schedule/import/confirm', scheduleImport.confirm);
const personalProfile = require('../controllers/personalProfileController');
router.get('/student/personal-information', personalProfile.getOwn);
router.patch('/student/personal-information', personalProfile.patchOwn);
router.get('/student/academic-enrollments', getAcademicEnrollments);
router.get('/student/academic-enrollments/:enrollmentId/grade-consents', listGradeConsents);
router.put('/student/academic-enrollments/:enrollmentId/grade-consents/:applicationId', changeGradeConsent);
router.put('/student', updateStudentProfile);
router.patch('/student', updateStudentProfile);
router.post('/student/experience-projects', createStudentExperienceProject);
router.put('/student/experience-projects/:id', updateStudentExperienceProject);
router.delete('/student/experience-projects/:id', deleteStudentExperienceProject);
router.post('/student/completion-animation-shown', markStudentProfileCompletionAnimationShown);
router.post('/student/picture', uploadImage.single('image'), handleUploadError, uploadStudentProfilePicture);
router.post('/student/cv', uploadCv.single('cv'), handleUploadError, uploadStudentCv);
router.patch('/student/cv', uploadCv.single('cv'), handleUploadError, uploadStudentCv);
router.get('/student/cv/download', downloadStudentCv);
router.delete('/student/cv', deleteStudentCv);

module.exports = router;
