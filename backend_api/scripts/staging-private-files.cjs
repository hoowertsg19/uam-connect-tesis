"use strict";
// Precarga exclusiva del laboratorio: no modifica el arranque del piloto.
if (process.env.STAGING_SYNTHETIC_ONLY !== 'true' || process.env.CV_LOCAL_DIR !== '/data/cvs' || process.env.INSTITUTIONAL_ROSTER_DIR !== '/data/rosters') throw Error('STAGING_PRIVATE_FILES_GUARD');
process.umask(0o077);
const fs = require('node:fs');
for (const dir of ['/data/cvs','/data/rosters','/data/journal']) {
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  fs.chmodSync(dir,0o700);
}
