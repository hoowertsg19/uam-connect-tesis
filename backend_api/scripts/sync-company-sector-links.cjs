'use strict';

const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { sectors } = require('../src/constants/companySectors');
const output = path.resolve(__dirname, '../../app_movil/lib/core/constants/company_sector_links.dart');
const labels = sectors.map(({ label }) => `  '${label.replaceAll("'", "\\'")}',`).join('\n');

writeFileSync(output, `// Generado por backend_api/scripts/sync-company-sector-links.cjs.
// Lista pública para validar enlaces antes de cargar datos del servidor.
const companySectorLinkLabels = <String>{
${labels}
};
`);
