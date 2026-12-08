const fs = require('fs');
const path = require('path');
const multer = require('multer');
const AppError = require('../utils/AppError');

const PRODUCT_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/products');
fs.mkdirSync(PRODUCT_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, PRODUCT_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `product-${unique}${safeExt}`);
  }
});

function imageFileFilter(_req, file, cb) {
  const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  if (!allowed.has(file.mimetype)) {
    return cb(new AppError('Only PNG, JPG, JPEG, or WEBP product images are allowed.', 400, 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
}

const uploadProductImage = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

module.exports = {
  PRODUCT_UPLOAD_DIR,
  uploadProductImage
};
