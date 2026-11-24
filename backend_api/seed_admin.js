'use strict';
// La inicialización administrativa exige conexión y credenciales explícitas, sin valores predefinidos.
if (require.main === module) {
  console.error('Usa node scripts/create-admin.js con BOOTSTRAP_DATABASE_URL, ADMIN_EMAIL y ADMIN_INITIAL_PASSWORD definidos en tu entorno.');
  process.exitCode = 1;
}
