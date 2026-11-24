const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function test() {
  try {
    const count = await p.companyProfile.count({ where: { approvalStatus: 'APPROVED' } });
    console.log('activeCompanies OK:', count);
    const jobs = await p.job.count({ where: { status: 'OPEN' } });
    console.log('publishedJobs OK:', jobs);
    const accepted = await p.application.count({ where: { status: 'ACCEPTED' } });
    console.log('acceptedApplications OK:', accepted);
    console.log('ALL OK');
  } catch (e) {
    console.error('PRISMA ERROR:', e.message.slice(0, 400));
  } finally {
    await p.$disconnect();
  }
}
test();
