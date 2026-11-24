'use strict';
// Entrada retirada: nunca crear cuentas con credenciales conocidas ni modificar datos reales.
if (require.main === module) {
  console.error('Este script de desarrollo fue retirado. Usa npm run test:integration:local para crear datos ficticios en una base temporal.');
  process.exitCode = 1;
}
