const { v2: cloudinary } = require('cloudinary');
if (process.env.NODE_ENV !== 'test') require('dotenv').config(); // Load environment variables here just in case

// Configurar conexión con Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

module.exports = cloudinary;
