// Handles player image uploads (Multer), validation and deletion in uploads/.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const multer = require('multer');
const { PLAYER_LIMITS } = require('./validator');

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');

// Allowed image types mapped to the extension used to store them.
const IMAGE_EXTENSIONS = Object.freeze({
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/avif': '.avif'
});

// Value for the "accept" attribute of the file input.
const IMAGE_ACCEPT = Object.keys(IMAGE_EXTENSIONS).join(',');

// Upload size limit in MB, used in messages.
const IMAGE_MAX_MB = PLAYER_LIMITS.IMAGE_MAX_BYTES / (1024 * 1024);

// Multer setup: where to save, how to name files and which types to accept.
const upload = multer({
    storage: multer.diskStorage({
        // Creates uploads if needed and saves the file there
        destination: (req, file, callback) => {
            fs.mkdir(UPLOADS_DIR, { recursive: true })
                .then(() => callback(null, UPLOADS_DIR), callback);
        },
        // Random name: player-<uuid>.<extension from the MIME type>
        filename: (req, file, callback) => {
            callback(null, `player-${crypto.randomUUID()}${IMAGE_EXTENSIONS[file.mimetype]}`);
        }
    }),
    limits: {
        files: 1,
        fileSize: PLAYER_LIMITS.IMAGE_MAX_BYTES
    },
    // Rejects types that are not an allowed image
    fileFilter: (req, file, callback) => {
        if (IMAGE_EXTENSIONS[file.mimetype]) {
            return callback(null, true);
        }
        const error = new Error(`Unsupported image type: ${file.mimetype}`);
        error.code = 'INVALID_IMAGE_TYPE';
        return callback(error);
    }
});

// Middleware that reads the form and stores its "image" file.
const imageUpload = upload.single('image');

// Returns a user message for upload errors, or null for other errors.
function uploadErrorMessage(error) {
    if (error.code === 'INVALID_IMAGE_TYPE') {
        return 'La imagen debe estar en formato JPG, PNG, WEBP, GIF o AVIF.';
    }
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return `La imagen no puede superar los ${IMAGE_MAX_MB} MB.`;
        }
        if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
            return 'Solo se puede subir una imagen.';
        }
        return 'El formulario enviado no es válido.';
    }
    return null;
}

// Deletes an image from uploads without throwing errors.
async function deleteImage(fileName) {
    if (!fileName) return;
    try {
        // basename() keeps the path inside UPLOADS_DIR
        await fs.rm(path.join(UPLOADS_DIR, path.basename(fileName)), { force: true });
    } catch (error) {
        console.error(`Could not delete the image ${fileName}:`, error);
    }
}

module.exports = {
    IMAGE_ACCEPT,
    IMAGE_MAX_MB,
    UPLOADS_DIR,
    deleteImage,
    imageUpload,
    uploadErrorMessage
};
