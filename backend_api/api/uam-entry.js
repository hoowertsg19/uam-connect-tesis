'use strict';

const app = require('../src/index');
const routingKeys = ['__uam_path', '__uam_route'];

// No listener. Express recibe la ruta original o la ruta de la reescritura de Vercel.
module.exports = (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/api/uam-entry') {
    const paths = url.searchParams.getAll('__uam_path');
    const mapped = paths[0] || '';
    const invalid = paths.length !== 1 || !mapped || mapped.length > 2048 ||
      /[\\?#\x00-\x1f]/.test(mapped) ||
      mapped.split('/').some(segment => {
        const dots = segment.replace(/%2e/gi, '.');
        return !segment || dots === '.' || dots === '..';
      });
    url.pathname = invalid ? '/api/_route_not_found' : '/api/' + mapped;
  }
  // Vercel puede instalar un getter que captura la URL anterior a la reescritura.
  // Limpiamos ambas representaciones sin sustituir el parser de Express.
  const query = Object.hasOwn(req, 'query') ? req.query : null;
  for (const key of routingKeys) {
    url.searchParams.delete(key);
    if (query && Object.hasOwn(query, key)) delete query[key];
  }
  req.url = url.pathname + url.search;
  return app(req, res);
};
