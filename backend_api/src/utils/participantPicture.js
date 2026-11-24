'use strict';

const PROFILE_PICTURE_FOLDER = 'uam_connect_profiles';
const participantPicturePath = (userId, version) => `/api/profile/photos/${userId}/${version}`;

function participantPictureAsset(userId, version) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(userId)) return null;
  const match = /^(legacy-)?([1-9]\d{0,15})$/.exec(version);
  if (!match) return null;
  return match[1]
    ? { publicId: `${PROFILE_PICTURE_FOLDER}/migrated_student_${userId}_${match[2]}` }
    : { publicId: `${PROFILE_PICTURE_FOLDER}/student_${userId}`, version };
}

module.exports = { PROFILE_PICTURE_FOLDER, participantPicturePath, participantPictureAsset };
