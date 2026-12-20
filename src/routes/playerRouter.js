// Player routes: create, detail, edit, delete and the AJAX duplicate-name check.
const express = require('express');
const {
    isPlayerNameTaken,
    PLAYER_LIMITS,
    REVIEW_LIMITS,
    todayISO,
    validatePlayer
} = require('../utils/validator');
const {
    IMAGE_ACCEPT,
    IMAGE_MAX_MB,
    deleteImage,
    imageUpload,
    uploadErrorMessage
} = require('../utils/images');
const {
    playerUrl,
    positionOptions,
    ratingOptions,
    renderConfirmation,
    renderError,
    renderPlayerNotFound,
    toPlayerView,
    toReviewView
} = require('../utils/viewHelpers');

// Returns the edit form URL when there is a player id, or the create form URL.
const playerFormUrl = (playerId) => (playerId ? `/player/${playerId}/edit` : '/player/new');

// Returns true if the request expects a JSON response.
function wantsJsonResponse(req) {
    return req.path.startsWith('/api/') ||
        (req.get('accept') || '').includes('application/json');
}

// Returns the date a number of years ago as YYYY-MM-DD for the date input limits.
function dateYearsAgo(years, now = new Date()) {
    const year = now.getFullYear() - years;
    const month = now.getMonth();
    const day = Math.min(now.getDate(), new Date(year, month + 1, 0).getDate());
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Runs Multer and answers with an error if the uploaded file is rejected.
function receivePlayerImage(req, res, next) {
    imageUpload(req, res, (error) => {
        if (!error) return next();
        const message = uploadErrorMessage(error);
        if (!message) return next(error); // Other errors go to the 500 handler
        if (wantsJsonResponse(req)) {
            return res.status(400).json({ error: message, errors: [message] });
        }
        return renderError(res, {
            title: 'Error al subir la imagen',
            message,
            retryUrl: playerFormUrl(req.params.id)
        });
    });
}

// Creates the player router.
module.exports = function createPlayerRouter(store) {
    const router = express.Router();

    // Renders the player form empty to create, or filled in to edit.
    function renderPlayerForm(res, player) {
        const isEdit = Boolean(player);
        const now = new Date();
        return res.render('playerForm', {
            player: isEdit ? toPlayerView(player) : null,
            isEdit,
            formTitle: isEdit ? 'Editar jugador' : 'Crear nuevo jugador',
            submitLabel: isEdit ? 'Guardar cambios' : 'Guardar',
            action: isEdit ? playerFormUrl(player._id) : '/player',
            cancelUrl: isEdit ? playerUrl(player._id) : '/',
            positions: positionOptions(player?.position),
            hasPosition: Boolean(player?.position),
            limits: PLAYER_LIMITS,
            imageAccept: IMAGE_ACCEPT,
            imageMaxMb: IMAGE_MAX_MB,
            minBirthDate: dateYearsAgo(PLAYER_LIMITS.AGE_MAX, now),
            maxBirthDate: dateYearsAgo(PLAYER_LIMITS.AGE_MIN, now)
        });
    }

    // Creates or updates a player, validating data and managing its image.
    async function savePlayer(req, res) {
        let imageSaved = false;
        const wantsJson = wantsJsonResponse(req);
        try {
            // When editing, checks that the player exists
            const playerId = req.params.id;
            const existingPlayer = playerId ? await store.getPlayer(playerId) : null;
            if (playerId && !existingPlayer) {
                if (wantsJson) {
                    return res.status(404).json({
                        error: 'El jugador solicitado no existe.',
                        errors: ['El jugador solicitado no existe.']
                    });
                }
                return renderPlayerNotFound(res);
            }

            // Validates the fields, including a repeated name
            const validation = validatePlayer(req.body, {
                existingPlayers: await store.getPlayerNames(),
                excludeId: playerId
            });
            if (!validation.valid) {
                if (wantsJson) {
                    return res.status(400).json({
                        error: 'Corrige los datos del jugador.',
                        errors: validation.errors,
                        fieldErrors: validation.fieldErrors
                    });
                }
                return renderError(res, {
                    title: 'Datos del jugador no válidos',
                    message: 'Corrige los siguientes errores:',
                    errors: validation.errors,
                    backUrl: existingPlayer ? playerUrl(playerId) : '/',
                    backLabel: existingPlayer ? 'Volver al jugador' : 'Volver a la página principal',
                    retryUrl: playerFormUrl(playerId)
                });
            }

            // Chooses the image: a new upload wins, otherwise keep the old one unless removed
            const removeImage = req.body.remove_image === 'true' || req.body.remove_image === '1';
            let image = null;
            if (req.file) {
                image = req.file.filename;
            } else if (existingPlayer && !removeImage) {
                image = existingPlayer.image ?? null;
            }

            const player = {
                ...validation.values,
                image
            };

            // Updates the existing player or inserts a new one
            let savedId = playerId;
            if (existingPlayer) {
                // False if the player was deleted while the form was being sent
                const updated = await store.updatePlayer(playerId, player);
                if (!updated) {
                    if (wantsJson) {
                        return res.status(404).json({
                            error: 'El jugador solicitado no existe.',
                            errors: ['El jugador solicitado no existe.']
                        });
                    }
                    return renderPlayerNotFound(res);
                }
            } else {
                savedId = await store.addPlayer(player);
            }
            imageSaved = true; // The new image must not be deleted now

            // Deletes the old image when it has been replaced or removed
            if (existingPlayer?.image && (req.file || removeImage)) {
                await deleteImage(existingPlayer.image);
            }
            if (wantsJson) {
                return res.status(200).json({ success: true, id: String(savedId) });
            }
            return renderConfirmation(res, {
                title: existingPlayer ? 'Jugador actualizado' : 'Jugador creado',
                message: `El jugador "${player.player_name}" se ha ${existingPlayer ? 'actualizado' : 'creado'} correctamente.`,
                backUrl: playerUrl(savedId),
                backLabel: 'Ver jugador'
            });
        } catch (error) {
            // Answers JSON 500 for API requests and rethrows for the general error page
            if (!wantsJson) throw error;
            console.error('Could not save player:', error);
            return res.status(500).json({
                error: 'No se pudieron guardar los datos del jugador.',
                errors: ['No se pudieron guardar los datos del jugador.']
            });
        } finally {
            // Deletes the uploaded image if the player was not saved
            if (!imageSaved) {
                await deleteImage(req.file?.filename);
            }
        }
    }

    // CREATE: empty form, duplicate-name check and create player
    router.get('/player/new', (req, res) => renderPlayerForm(res, null));
    router.get('/api/player/check-name', async (req, res) => {
        const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
        const excludeId = req.query.excludeId;
        if (!name) {
            return res.status(400).json({
                error: 'El nombre del jugador es obligatorio.',
                errors: ['El nombre del jugador es obligatorio.']
            });
        }
        if (excludeId !== undefined && typeof excludeId !== 'string') {
            return res.status(400).json({
                error: 'El identificador del jugador no es válido.',
                errors: ['El identificador del jugador no es válido.']
            });
        }

        const existingPlayers = await store.getPlayerNames();
        return res.json({
            exists: isPlayerNameTaken(existingPlayers, name, excludeId || null)
        });
    });
    router.post('/player', receivePlayerImage, savePlayer);

    // DETAIL: player data, its reviews and the empty review form
    router.get('/player/:id', async (req, res) => {
        const player = await store.getPlayer(req.params.id);
        if (!player) return renderPlayerNotFound(res);

        const reviews = await store.getReviews(req.params.id);
        return res.render('playerDetail', {
            player: toPlayerView(player),
            reviews: reviews.map(toReviewView),
            hasReviews: reviews.length > 0, // Hides the "no reviews" text
            ratings: ratingOptions(),
            limits: REVIEW_LIMITS,
            today: todayISO()
        });
    });

    // EDIT: filled form and update player
    router.get('/player/:id/edit', async (req, res) => {
        const player = await store.getPlayer(req.params.id);
        if (!player) return renderPlayerNotFound(res);
        return renderPlayerForm(res, player);
    });
    router.post('/player/:id/edit', receivePlayerImage, savePlayer);

    // DELETE (AJAX): deletes the player, its reviews and its image
    router.delete('/api/player/:id', async (req, res) => {
        const player = await store.deletePlayer(req.params.id);
        if (!player) {
            return res.status(404).json({ error: 'El jugador solicitado no existe o ya se ha borrado.' });
        }

        await deleteImage(player.image);
        return res.json({
            message: `El jugador "${player.player_name}" y sus reseñas se han borrado correctamente.`,
            redirectUrl: '/'
        });
    });

    return router;
};
