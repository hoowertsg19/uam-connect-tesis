'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
if (process.env.RUN_DATABASE_TESTS !== '1' || process.env.RUN_BACKUP_ROUNDTRIP !== '1' || !process.env.UAM_TEST_PG_CONTAINER) {
  test('respaldo/restauración PostgreSQL opt-in', { skip: 'Requiere contenedor desechable y RUN_BACKUP_ROUNDTRIP=1' }, () => {});
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['localhost','127.0.0.1'].includes(target.hostname) || !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname) || !/^uam-test-[a-z0-9-]+$/.test(process.env.UAM_TEST_PG_CONTAINER)) throw Error('Base desechable requerida');
  test('backup y restore reales conservan documentos/padrón/referencias y rechazan destino ocupado o alteración', { timeout: 90000 }, async () => {
    const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
    const { Client } = require('pg');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(),'uam-roundtrip-test-'));
    const restoredName = target.pathname.slice(1) + '_restore';
    const owner = new Client({ connectionString: target.href });
    const db = require('../src/config/prisma');
    const old = { DATABASE_URL: process.env.DATABASE_URL, CV_STORAGE_DRIVER: process.env.CV_STORAGE_DRIVER, CV_LOCAL_DIR: process.env.CV_LOCAL_DIR, INSTITUTIONAL_ROSTER_DIR: process.env.INSTITUTIONAL_ROSTER_DIR };
    let created = false;
    try {
      process.env.CV_STORAGE_DRIVER='local'; process.env.CV_LOCAL_DIR=path.join(dir,'cv-source'); process.env.INSTITUTIONAL_ROSTER_DIR=path.join(dir,'roster-source');
      await fs.mkdir(process.env.CV_LOCAL_DIR);
      const suffix=crypto.randomUUID();
      const admin=await db.user.create({data:{email:`admin-${suffix}@example.invalid`,passwordHash:'fixture',role:'ADMIN'}});
      const company=await db.user.create({data:{email:`company-${suffix}@example.invalid`,passwordHash:'fixture',role:'COMPANY',companyProfile:{create:{companyName:'Ficticia',contactName:'Equipo',nif:suffix,sector:'Tecnología',phone:'00000000',location:'Managua'}}},include:{companyProfile:true}});
      const user=await db.user.create({data:{email:`student-${suffix}@example.invalid`,passwordHash:'fixture',role:'STUDENT'}});
      const bytes=require('./corePdfFixture')(); const sha=crypto.createHash('sha256').update(bytes).digest('hex');
      await fs.writeFile(path.join(process.env.CV_LOCAL_DIR,'fixture.pdf'),bytes);
      const cv=await db.cvDocument.create({data:{userId:user.id,storageKey:'local_cv:fixture.pdf',originalName:'CV ficticio.pdf',sha256:sha,byteSize:bytes.length}});
      await db.studentProfile.create({data:{userId:user.id,cif:'11224466',firstName:'Prueba',lastName:'Ficticia',major:'Sistemas',cvUrl:cv.storageKey}});
      const job=await db.job.create({data:{companyProfileId:company.companyProfile.id,title:'Prueba',description:'Ficticia',status:'OPEN'}});
      const version=await db.jobVersion.create({data:{jobId:job.id,versionNumber:1,title:'Prueba',description:'Ficticia',opportunityType:'INTERNSHIP',targetCareers:['Sistemas'],modality:'REMOTE',slotsAvailable:1,applicationLimit:25,schedule:'Prueba',contactDetails:'example.invalid',benefitsConditions:'Ficticias'}});
      await db.job.update({where:{id:job.id},data:{currentVersionId:version.id}});
      const application=await db.application.create({data:{userId:user.id,jobId:job.id,jobVersionId:version.id,cvDocumentId:cv.id,appliedCvUrl:cv.storageKey}});
      const book=new(require('exceljs').Workbook)(); const sheet=book.addWorksheet('Padron');
      sheet.addRow(['cif','academicStatus','firstName','lastName','email','major','active','graduationYear','gender','faculty']);
      sheet.addRow(['11224466','STUDENT','Prueba','Ficticia','test@uamv.edu.ni','Sistemas',true,2027,'Femenino','Ingeniería']);
      await require('../src/services/institutionalRosterSource').activateRoster({buffer:Buffer.from(await book.xlsx.writeBuffer()),actorUserId:admin.id,filename:'ficticio.xlsx'});
      const tools=require('../scripts/backup-restore'); const directory=path.join(dir,'backup');
      assert.equal((await tools.backup({directory})).verified,true);
      await owner.connect();
      if(!/^uam_test_[a-z0-9_]+_restore$/.test(restoredName))throw Error('Destino inesperado');
      await owner.query(`CREATE DATABASE "${restoredName}"`); created=true;
      const destination=new URL(target);destination.pathname='/'+restoredName;
      process.env.DATABASE_URL=destination.href;process.env.CV_LOCAL_DIR=path.join(dir,'cv-restored');process.env.INSTITUTIONAL_ROSTER_DIR=path.join(dir,'roster-restored');
      const manifest=await fs.readFile(path.join(directory,'manifest.json'));
      const opts={directory,'expected-manifest-sha256':crypto.createHash('sha256').update(manifest).digest('hex')};
      assert.equal((await tools.restore(opts)).verified,true);
      const restored=new Client({connectionString:destination.href});await restored.connect();
      try {
        const row=(await restored.query('SELECT "cvDocumentId","jobVersionId","appliedCvUrl" FROM "Application" WHERE id=$1',[application.id])).rows[0];
        assert.equal(row.cvDocumentId,cv.id);assert.equal(row.jobVersionId,version.id);assert.equal(row.appliedCvUrl,cv.storageKey);
      }finally{await restored.end();}
      assert.deepEqual(await fs.readFile(path.join(process.env.CV_LOCAL_DIR,'fixture.pdf')),bytes);
      await assert.rejects(tools.restore(opts),/DATABASE_DESTINATION_NOT_EMPTY/);
      await fs.writeFile(path.join(directory,'objects','fixture.pdf'),'tampered synthetic');
      await assert.rejects(tools.restore(opts),/HASH_MISMATCH/);
    } finally {
      await db.$disconnect();
      if(created){if(!/^uam_test_[a-z0-9_]+_restore$/.test(restoredName))throw Error('Destino inesperado');await owner.query(`DROP DATABASE "${restoredName}" WITH (FORCE)`);}
      await owner.end();
      for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
      if(path.dirname(dir)!==path.resolve(os.tmpdir())||!path.basename(dir).startsWith('uam-roundtrip-test-'))throw Error('Ruta temporal inesperada');
      await fs.rm(dir,{recursive:true,force:true});
    }
  });
}
