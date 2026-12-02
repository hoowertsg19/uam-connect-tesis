const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const os = require('os');
const { serverless, validateServerlessDependencies } = require('./config/serverlessRuntime');
const { rateStore } = require('./middlewares/postgresRateStore');

if (process.env.NODE_ENV !== 'test' && !serverless()) dotenv.config({ quiet: true });
const academicPilot = require('./config/academicPilot');
if (serverless()) {
  const prohibited = ['PRIVACY_POLICY_APPROVED', 'PUSH_ENABLED',
    'AI_EXTERNAL_ENABLED', 'AI_MATCH_ENABLED', 'ACADEMIC_SCHEDULE_AI_ENABLED'];
  if (!academicPilot.enabled()) prohibited.push('PRIVATE_PERSONAL_PROFILE_ENABLED');
  const scheduler = process.env.UAM_CRON_SECRET?.trim();
  if (process.env.CV_STORAGE_DRIVER !== 'r2' || process.env.IMAGE_STORAGE_PROVIDER !== 'r2'
      || prohibited.some(name => process.env[name]?.trim().toLowerCase() === 'true')
      || !scheduler || scheduler.length < 32 || scheduler !== process.env.UAM_CRON_SECRET
      || [process.env.JWT_SECRET, process.env.OTP_SECRET].some(secret => secret?.trim() === scheduler)) {
    throw new Error('INVALID_THESIS_SERVERLESS_CONFIGURATION');
  }
}
require('./config/runtimeSecurity').validateRuntimeSecurity();
require('./config/localPostgres').useLocalPostgres('runtime');
academicPilot.assertRuntime();
const prisma = require('./config/prisma');
const production = process.env.NODE_ENV === 'production';
if (production) {
  if (process.env.IMAGE_STORAGE_PROVIDER === 'local') throw new Error('IMAGES_LOCAL_STORAGE_DEVELOPMENT_ONLY');
  if (String(process.env.AI_EXTERNAL_ENABLED).toLowerCase()==='true') throw new Error('La IA externa no está habilitada en este piloto.');
  const origins = String(process.env.CORS_ORIGIN || '').split(',').map(value => value.trim());
  if (!origins.length || origins.some(value => {
    try { const url = new URL(value); return url.protocol !== 'https:' || url.origin !== value || Boolean(url.username || url.password); }
    catch { return true; }
  })) throw new Error('Configura únicamente orígenes HTTPS explícitos en CORS_ORIGIN para el panel.');
}

const app = express();
const PORT = process.env.PORT || 5000;
if (production) app.set('trust proxy', 1);

// Importar rutas
const authRoutes = require('./routes/authRoutes');
const jobRoutes = require('./routes/jobRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const profileRoutes = require('./routes/profileRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const participantRoutes = require('./routes/participantRoutes');
const companyRoutes = require('./routes/companyRoutes');

// Middlewares de Seguridad Globales
app.use(helmet());
app.use('/api',(_req,res,next)=>{res.setHeader('Cache-Control','private, no-store');next();});

const allowedOrigins = String(process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:3001').split(',').map(v=>v.trim());
// Puertos locales fijos: app Flutter en 3000 y panel en 3001; producción mantiene su lista explícita.
if (!production) allowedOrigins.push('http://localhost:3000', 'http://localhost:3001');
app.use(cors({ origin(origin, callback) { callback(null, !origin || allowedOrigins.includes(origin)); }, credentials: true, exposedHeaders: ['Content-Disposition'] }));

const authLimiter = rateLimit({
  ...rateStore('auth'),
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 60,
  message: {
    success: false,
    data: null,
    message: 'Demasiados intentos. Intenta de nuevo más tarde.',
  },
});

app.post('/api/internal/jobs/:kind', require('./services/scheduledJobs').createScheduledJobs().handler);

// Middlewares estándar
app.use('/api', require('./middlewares/operationLimits').ipLimit);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Endpoint de salud para contenedores Docker y orquestación
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'uam-connect-backend',
      timestamp: new Date().toISOString(),
    },
    message: 'UAM Connect API operativa.',
  });
});

// Readiness comprueba PostgreSQL; liveness sólo indica que el proceso responde.
app.get('/api/ready', async (req, res) => {
  let timer;
  try {
    await Promise.race([Promise.all([prisma.$queryRaw`SELECT 1`, validateServerlessDependencies()]),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),2000);timer.unref();})]);
    res.status(200).json({success:true,data:{status:'ready'},message:'Base de datos disponible.'});
  } catch { res.status(503).json({success:false,data:{status:'unavailable'},message:'Servicio temporalmente no disponible.'}); }
  finally { clearTimeout(timer); }
});

// Rutas de la API
app.post('/api/files/stage', require('./middlewares/authMiddleware'), async (req, res, next) => {
  try {
    const data = await require('./services/fileStaging').stageService.issue(req.user, req.body);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (error.statusCode && error.code) return res.status(error.statusCode).json({
      success: false, data: null, code: error.code, message: error.message,
    });
    return next(error);
  }
});
app.use('/api/auth', authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/vacancies', jobRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/media', require('./routes/mediaRoutes'));
app.use('/api/notifications', notificationRoutes);
app.use('/api/participants', participantRoutes);
app.use('/api/company', companyRoutes);

// Basic Route
app.get('/', (req, res) => {
  res.send('Bolsa de Trabajo UAM API is running...');
});

app.use((_req,res)=>res.status(404).json({success:false,data:null,message:'Recurso no encontrado.'}));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, data: null, message: 'El cuerpo de la solicitud no tiene un formato válido.' });
  }
  const status = err.statusCode || (err.type === 'entity.too.large' ? 413 : 500);
  res.status(status).json({success:false,data:null,message:status<500?err.message:'No se pudo completar la operación.'});
});

function getLocalIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const result = [];

  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;

    for (const entry of entries) {
      if (!entry) continue;
      if (entry.family !== 'IPv4') continue;
      if (entry.internal) continue;
      result.push(entry.address);
    }
  }

  return [...new Set(result)];
}

if (require.main === module && !serverless()) {
  const localDemo = academicPilot.isLocalDemo();
  const host = localDemo ? '127.0.0.1' : '0.0.0.0';
  app.listen(PORT, host, () => {
    console.log(`Server is running on http://${host}:${PORT}`);
    if (localDemo) return;
    const ips = getLocalIpv4Addresses();
    if (ips.length > 0) {
      console.log('Local network access:');
      for (const ip of ips) {
        console.log(` - http://${ip}:${PORT}`);
      }
    }
  });
}

module.exports = app;
