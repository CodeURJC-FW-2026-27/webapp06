'use strict';

const crypto = require('node:crypto');
const express = require('express');
const fs = require('node:fs/promises');
const multer = require('multer');
const { ObjectId } = require('mongodb');
const path = require('node:path');
const {
    PLAYER_LIMITS,
    validateImageFile,
    validatePlayer,
    playerNameExists
} = require('../utils/validator');

const imagesDirectory = path.resolve(__dirname, '..', 'images');

const upload = multer({
    storage: multer.diskStorage({
        destination: async (req, file, callback) => {
            try {
                await fs.mkdir(imagesDirectory, { recursive: true });
                callback(null, imagesDirectory);
            } catch (error) {
                callback(error);
            }
        },
        filename: (req, file, callback) => {
            const extension = path.extname(file.originalname);
            callback(null, `player-upload-${crypto.randomBytes(16).toString('hex')}${extension}`);
        }
    }),
    limits: {
        files: 1,
        fileSize: PLAYER_LIMITS.IMAGE_MAX_BYTES
    },
    fileFilter: (req, file, callback) => {
        if (!file.mimetype || !file.mimetype.startsWith('image/')) {
            const error = new Error('Only image files are allowed.');
            error.code = 'INVALID_IMAGE_TYPE';
            return callback(error);
        }
        callback(null, true);
    }
});

function renderError(res, {
    status = 400,
    title = 'Error en los datos del jugador',
    message,
    errors = [],
    backUrl = '/',
    backLabel = 'Volver a la página principal',
    retryUrl = '/player/new'
}) {
    return res.status(status).render('error', {
        ok: false,
        title,
        message,
        errors,
        hasErrors: errors.length > 0,
        backUrl,
        backLabel,
        retryUrl
    });
}

function getRetryUrl(req) {
    return req.params.id
        ? `/player/${encodeURIComponent(req.params.id)}/edit`
        : '/player/new';
}

function isValidObjectId(id) {
    return ObjectId.isValid(id) && String(new ObjectId(id)) === String(id);
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function dateYearsAgo(years, now = new Date()) {
    const year = now.getFullYear() - years;
    const month = now.getMonth();
    const day = Math.min(now.getDate(), new Date(year, month + 1, 0).getDate());
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function handleImageUpload(req, res, next) {
    upload.single('image')(req, res, (error) => {
        if (!error) {
            return next();
        }

        let status = 400;
        let message;
        if (error.code === 'INVALID_IMAGE_TYPE') {
            message = 'Solo se permiten archivos de imagen.';
        } else if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
            message = `La imagen no puede superar los ${PLAYER_LIMITS.IMAGE_MAX_BYTES / (1024 * 1024)} MB.`;
        } else if (error instanceof multer.MulterError && error.code === 'LIMIT_UNEXPECTED_FILE') {
            message = 'Solo se puede subir una imagen.';
        } else if (error instanceof multer.MulterError) {
            message = 'La solicitud de subida de imagen no es válida.';
        } else {
            console.error('Could not upload the player image:', error);
            status = 500;
            message = 'No se pudo subir la imagen debido a un error del servidor.';
        }

        return res.status(status).json({ errors: [message] });
    });
}

async function removeFile(filePath) {
    try {
        await fs.unlink(filePath);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }
}

async function removeUploadedFile(file) {
    if (file) {
        await removeFile(file.path);
    }
}

async function removeStoredImage(imagePath, playerId, store) {
    if (typeof imagePath !== 'string' || !imagePath.startsWith('/images/')) {
        return false;
    }

    const fileName = imagePath.slice('/images/'.length);
    if (!fileName || fileName === '.' || fileName === '..' || path.basename(fileName) !== fileName) {
        return false;
    }

    if (store.getPlayerByImage) {
        const otherPlayer = await store.getPlayerByImage(imagePath, playerId);
        if (otherPlayer) {
            return false;
        }
    }

    await removeFile(path.join(imagesDirectory, fileName));
    return true;
}

function getPlayerErrors(validation, file, existingPlayer) {
    const errors = [...validation.errors];

    if (file) {
        const imageValidation = validateImageFile(file);
        if (!imageValidation.valid) {
            errors.push(imageValidation.error);
        }
    } else if (!existingPlayer || !existingPlayer.image) {
        errors.push('La imagen es obligatoria.');
    }

    return errors;
}

function createPlayerStore(source) {
    if (typeof source.collection !== 'function') {
        return source;
    }

    const players = source.collection('players');
    return {
        getPlayers: () => players.find({}).toArray(),
        getPlayer: (playerId) => players.findOne({ _id: new ObjectId(playerId) }),
        getPlayerByName: (name, excludeId) => {
            const filter = {
                player_name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' }
            };
            if (excludeId) {
                filter._id = { $ne: new ObjectId(excludeId) };
            }
            return players.findOne(filter);
        },
        addPlayer: async (player) => {
            const result = await players.insertOne(player);
            return { ...player, _id: result.insertedId };
        },
        updatePlayer: (playerId, player) => players.updateOne(
            { _id: new ObjectId(playerId) },
            { $set: player }
        ),
        getPlayerByImage: (imagePath, excludeId) => {
            const filter = { image: imagePath };
            if (excludeId) {
                filter._id = { $ne: new ObjectId(excludeId) };
            }
            return players.findOne(filter);
        }
    };
}

/**
 * Player creation and editing routes.
 *
 * Mount this router before a detail router so its form routes are registered first.
 *
 * The store contract is:
 *   addPlayer(player)              -> the created player
 *   getPlayers()                   -> all players
 *   getPlayer(playerId)            -> player | null
 *   getPlayerByName(name, excludeId) -> player | null (optional)
 *   updatePlayer(playerId, player) -> true if the player was updated
 *   getPlayerByImage(imagePath, excludeId) -> player | null (optional)
 *
 * Usage in app.js:
 *   app.use(require('./routes/playerRouter')(store));
 *
 * Routes:
 *   GET  /player/new       render the creation form
 *   GET  /players/check-name check for a duplicate player name
 *   POST /player           create a player
 *   GET  /player/:id/edit  render the editing form
 *   POST /player/:id/edit  update a player
 */
module.exports = function createPlayerRouter(source) {
    const store = createPlayerStore(source);
    const router = express.Router();

    const positionOptions = (selectedPosition) => [
        { value: 'portero', label: 'Portero' },
        { value: 'defensa', label: 'Defensa' },
        { value: 'centrocampista', label: 'Centrocampista' },
        { value: 'delantero', label: 'Delantero' }
    ].map((position) => ({
        ...position,
        selected: position.value === selectedPosition
    }));

    const renderForm = (res, player, playerId) => {
        const formPlayer = player
            ? {
                ...player,
                id: String(player.id ?? player._id ?? playerId)
            }
            : null;
        const isEdit = Boolean(formPlayer);
        const options = positionOptions(formPlayer && formPlayer.position);
        const now = new Date();

        return res.render('playerForm', {
            player: formPlayer,
            isEdit,
            formTitle: isEdit ? 'Editar jugador' : 'Crear nuevo jugador',
            submitLabel: isEdit ? 'Guardar cambios' : 'Guardar',
            action: isEdit ? `/player/${encodeURIComponent(playerId)}/edit` : '/player',
            hasPosition: options.some((position) => position.selected),
            positionOptions: options,
            hasImage: Boolean(formPlayer && formPlayer.image),
            minBirthDate: dateYearsAgo(PLAYER_LIMITS.AGE_MAX, now),
            maxBirthDate: dateYearsAgo(PLAYER_LIMITS.AGE_MIN, now)
        });
    };

    const renderNotFound = (res) => renderError(res, {
        status: 404,
        title: 'Jugador no encontrado',
        message: 'El jugador solicitado no existe.',
        retryUrl: '/player/new'
    });

    const renderInvalidId = (res) => renderError(res, {
        status: 404,
        title: 'No encontrado',
        message: 'El identificador del jugador no es válido.'
    });

    const handle = (fn, jsonErrors = false) => async (req, res) => {
        try {
            await fn(req, res);
        } catch (err) {
            console.error(err);
            if (req.file && !req.uploadedImageSaved) {
                try {
                    await removeUploadedFile(req.file);
                } catch (cleanupError) {
                    console.error('Could not remove the uploaded player image:', cleanupError);
                }
            }
            if (jsonErrors || req.method === 'POST') {
                return res.status(jsonErrors ? 500 : 400).json({
                    errors: [jsonErrors
                        ? 'No se pudo comprobar el nombre del jugador.'
                        : 'No se pudieron guardar los datos del jugador.']
                });
            }
            return renderError(res, {
                status: 500,
                title: 'Error del servidor',
                message: 'Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.',
                retryUrl: getRetryUrl(req)
            });
        }
    };

    const getExistingPlayers = async () => {
        if (typeof store.getPlayers !== 'function') {
            throw new TypeError('The store must implement getPlayers() for player validation.');
        }

        const players = await store.getPlayers();
        if (!Array.isArray(players)) {
            throw new TypeError('store.getPlayers() must return an array.');
        }
        return players;
    };

    router.get('/players/check-name', handle(async (req, res) => {
        const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
        const excludeId = req.query.excludeId;

        if (!name) {
            return res.status(400).json({ errors: ['El nombre del jugador es obligatorio.'] });
        }
        if (excludeId !== undefined && (typeof excludeId !== 'string' || !isValidObjectId(excludeId))) {
            return res.status(400).json({ errors: ['El identificador del jugador no es válido.'] });
        }

        const exists = typeof store.getPlayerByName === 'function'
            ? Boolean(await store.getPlayerByName(name, excludeId || null))
            : playerNameExists(name, await getExistingPlayers(), excludeId || null);
        return res.json({
            exists
        });
    }, true));

    router.get('/player/new', (req, res) => {
        return renderForm(res, null);
    });

    router.post('/player', handleImageUpload, handle(async (req, res) => {
        const existingPlayers = await getExistingPlayers();
        const validation = validatePlayer(req.body, { existingPlayers });
        const errors = getPlayerErrors(validation, req.file, null);

        if (errors.length > 0) {
            await removeUploadedFile(req.file);
            return res.status(400).json({ errors });
        }

        const player = {
            ...validation.values,
            image: `/images/${req.file.filename}`
        };

        const createdPlayer = await store.addPlayer(player);
        req.uploadedImageSaved = true;

        const createdId = createdPlayer && (createdPlayer._id ?? createdPlayer.id);
        if (!createdId) {
            throw new Error('The player store did not return the created player ID.');
        }

        return res.status(200).json({
            success: true,
            id: String(createdId)
        });
    }));

    router.get('/player/:id/edit', handle(async (req, res) => {
        if (!isValidObjectId(req.params.id)) {
            return renderInvalidId(res);
        }

        const player = await store.getPlayer(req.params.id);

        if (!player) {
            return renderNotFound(res);
        }

        return renderForm(res, player, req.params.id);
    }));

    router.post('/player/:id/edit', handleImageUpload, handle(async (req, res) => {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            await removeUploadedFile(req.file);
            return res.status(400).json({ errors: ['El identificador del jugador no es válido.'] });
        }

        const existingPlayer = await store.getPlayer(id);

        if (!existingPlayer) {
            await removeUploadedFile(req.file);
            return res.status(400).json({ errors: ['El jugador solicitado no existe.'] });
        }

        const existingPlayers = await getExistingPlayers();
        const validation = validatePlayer(req.body, {
            existingPlayers,
            excludeId: id
        });
        const errors = getPlayerErrors(validation, req.file, existingPlayer);

        if (errors.length > 0) {
            await removeUploadedFile(req.file);
            return res.status(400).json({ errors });
        }

        const updatedPlayer = {
            ...validation.values,
            image: req.file ? `/images/${req.file.filename}` : existingPlayer.image
        };

        const updateResult = await store.updatePlayer(id, updatedPlayer);
        if (updateResult === false || (updateResult && updateResult.matchedCount === 0)) {
            await removeUploadedFile(req.file);
            return res.status(400).json({ errors: ['El jugador solicitado no existe.'] });
        }

        req.uploadedImageSaved = true;

        if (req.file && existingPlayer.image) {
            try {
                await removeStoredImage(existingPlayer.image, id, store);
            } catch (cleanupError) {
                console.error('Could not remove the previous player image:', cleanupError);
            }
        }

        return res.status(200).json({
            success: true,
            id
        });
    }));

    return router;
};
