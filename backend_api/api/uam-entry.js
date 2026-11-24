'use strict';

const app = require('../src/index');

// No listener. Express recibe la ruta original o la ruta de la reescritura de Vercel.
module.exports = (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/api/uam-entry') {
    const paths = url.searchParams.getAll('__uam_path');
    const mapped = paths[0] || '';
    const invalid = paths.length !== 1 || !mapped || mapped.length > 2048 ||
      /[\\?#\x00-\x1f]/.test(mapped) ||
      mapped.split('/').some(segment => !segment || segment === '.' || segment === '..');
    url.pathname = invalid ? '/api/_route_not_found' : '/api/' + mapped;
  }
  url.searchParams.delete('__uam_path');
  url.searchParams.delete('__uam_route');
  req.url = url.pathname + url.search;
  return app(req, res);
};
