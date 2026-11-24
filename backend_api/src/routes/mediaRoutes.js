'use strict';

const express = require('express');
const prisma = require('../config/prisma');
const { publicId, publicPath, imageStore } = require('../services/imageStorage');

const router = express.Router();
router.get('/public/:id', async (req, res) => {
  const path = publicPath(req.params.id);
  const id = publicId(path);
  if (!id) return res.sendStatus(404);
  try {
    const [logo, gallery] = await Promise.all([
      prisma.user.count({ where: { role: 'COMPANY', profilePictureUrl: path } }),
      prisma.companyPhoto.count({ where: { url: path, publicId: 'r2:' + id } }),
    ]);
    if (!logo && !gallery) return res.sendStatus(404);
    const bytes = await imageStore.read('public', id);
    res.set('Cache-Control', 'no-store');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.type('image/jpeg').send(bytes);
  } catch {
    return res.sendStatus(502);
  }
});

module.exports = router;
