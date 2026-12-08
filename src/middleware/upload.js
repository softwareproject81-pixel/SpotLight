'use strict';
/**
 * Image upload (SDD §5.2, §8). Owner: Submissions and Moderation (Shaden).
 *  - uploadImage: multer, one optional field "image", JPEG/PNG/WebP only, 5 MB limit.
 *    The file is kept in memory and checked (MIME type, extension and file signature)
 *    BEFORE anything is written to disk. Over 5 MB -> 413 FILE_TOO_LARGE (errorHandler.js).
 *  - saveImage(file): writes a checked file to UPLOAD_DIR/YYYY/MM/<uuid>.<ext> and returns
 *    its public URL (/uploads/YYYY/MM/<uuid>.<ext>). Services call it only after validation
 *    and business rules pass, so rejected requests leave no files behind.
 *  - deleteImage(url): removes a file under /uploads (ignores missing files and other URLs).
 * Whether a field is required is decided by the service (required on create, optional on edit).
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const config = require('../config');
const { errors } = require('../utils/errors');

const MAX_BYTES = 5 * 1024 * 1024;

const TYPES = {
  'image/jpeg': { ext: 'jpg', exts: ['.jpg', '.jpeg'], magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', exts: ['.png'], magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { ext: 'webp', exts: ['.webp'], magic: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
};
const TYPE_MESSAGE = 'Image must be a JPEG, PNG or WebP file';

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 20 },
  fileFilter(req, file, cb) {
    const type = TYPES[file.mimetype];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!type || !type.exts.includes(ext)) return cb(errors.validation({ image: TYPE_MESSAGE }));
    cb(null, true);
  },
}).single('image');

/** multer + signature check. Leaves req.file undefined when no image was sent. */
function uploadImage(req, res, next) {
  parser(req, res, (err) => {
    if (err) return next(err);
    if (req.file) {
      const type = TYPES[req.file.mimetype];
      if (!type || req.file.size === 0 || !type.magic(req.file.buffer)) {
        return next(errors.validation({ image: TYPE_MESSAGE }));
      }
    }
    next();
  });
}

async function saveImage(file) {
  const type = TYPES[file.mimetype];
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const name = `${crypto.randomUUID()}.${type.ext}`;
  const dir = path.join(config.uploadDir, yyyy, mm);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), file.buffer, { flag: 'wx' });
  return `/uploads/${yyyy}/${mm}/${name}`;
}

async function deleteImage(url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return;
  const full = path.resolve(config.uploadDir, url.slice('/uploads/'.length));
  if (!full.startsWith(config.uploadDir + path.sep)) return; // never outside UPLOAD_DIR
  try {
    await fs.unlink(full);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`Could not delete image ${url}:`, err.message);
  }
}

module.exports = { uploadImage, saveImage, deleteImage, MAX_BYTES };
