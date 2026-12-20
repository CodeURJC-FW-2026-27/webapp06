// Review routes: create, edit, delete and nickname checks, with JSON answers for AJAX.
const express = require('express');
const {
    DUPLICATE_NICKNAME_MESSAGE,
    isNicknameTaken,
    validateReview
} = require('../utils/validator');
const {
    playerUrl,
    renderConfirmation,
    renderError,
    renderPlayerNotFound,
    toReviewView
} = require('../utils/viewHelpers');

// True for AJAX requests, which receive JSON answers.
const isApiRequest = (req) => req.originalUrl.startsWith('/api/');

// Renders the 404 error page for a missing review.
function renderReviewNotFound(res, playerId) {
    return renderError(res, {
        status: 404,
        title: 'Reseña no encontrada',
        message: 'La reseña solicitada no existe.',
        backUrl: playerUrl(playerId),
        backLabel: 'Volver al jugador'
    });
}

// Creates the review router.
module.exports = function createReviewRouter(store) {
    const router = express.Router();

    // Creates or updates a review after checking the player, the review and the fields.
    async function saveReview(req, res) {
        const { playerId, reviewId } = req.params;
        const api = isApiRequest(req); // True for AJAX routes: answer with JSON

        // The player must exist
        const player = await store.getPlayer(playerId);
        if (!player) {
            return api
                ? res.status(404).json({ error: 'El jugador solicitado no existe.' })
                : renderPlayerNotFound(res);
        }

        // When editing, the review must exist
        const existingReview = reviewId ? await store.getReview(playerId, reviewId) : null;
        if (reviewId && !existingReview) {
            return api
                ? res.status(404).json({ error: 'La reseña solicitada no existe.' })
                : renderReviewNotFound(res, playerId);
        }

        // Validates the fields, including a repeated nickname for this player
        const validation = validateReview(req.body, {
            existingReviews: await store.getReviews(playerId),
            excludeId: reviewId
        });
        if (!validation.valid) {
            // AJAX: the client shows the errors in the dialog and below the fields
            if (api) {
                return res.status(400).json({
                    error: 'Revisa los siguientes errores:',
                    errors: validation.errors,
                    fieldErrors: validation.fieldErrors
                });
            }
            return renderError(res, {
                title: existingReview ? 'No se pudo editar la reseña' : 'No se pudo crear la reseña',
                message: 'Revisa los siguientes errores:',
                errors: validation.errors,
                backUrl: playerUrl(playerId),
                backLabel: 'Volver al jugador'
            });
        }

        // Updates or creates the review in the database
        let review;
        if (existingReview) {
            const updated = await store.updateReview(playerId, reviewId, validation.values);
            if (!updated) {
                return api
                    ? res.status(404).json({ error: 'La reseña solicitada no existe.' })
                    : renderReviewNotFound(res, playerId);
            }
            review = { ...existingReview, ...validation.values };
        } else {
            const newId = await store.addReview(playerId, validation.values);
            review = { _id: newId, ...validation.values };
        }

        const message = `La reseña de "${validation.values.nickname}" se ha ${existingReview ? 'actualizado' : 'añadido'} correctamente.`;
        // AJAX: returns the review so the client adds it without reloading
        if (api) {
            return res.status(existingReview ? 200 : 201).json({
                message,
                review: toReviewView(review)
            });
        }
        // Without JavaScript: shows the confirmation page
        return renderConfirmation(res, {
            title: existingReview ? 'Reseña editada' : 'Reseña creada',
            message,
            backUrl: playerUrl(playerId),
            backLabel: 'Volver al jugador'
        });
    }

    // CREATE: HTML route for the form and API route for AJAX
    router.post('/player/:playerId/reviews', saveReview);
    router.post('/api/player/:playerId/reviews', saveReview);

    // AJAX: checks if a nickname is free among this player's reviews
    router.get('/api/player/:playerId/reviews/check-nickname', async (req, res) => {
        const player = await store.getPlayer(req.params.playerId);
        if (!player) return res.status(404).json({ error: 'El jugador solicitado no existe.' });

        const nickname = typeof req.query.nickname === 'string' ? req.query.nickname.trim() : '';
        const excludeId = typeof req.query.excludeId === 'string' ? req.query.excludeId.trim() || null : null;
        const reviews = await store.getReviews(req.params.playerId);
        // Same rule and message as the server validation
        const taken = nickname !== '' && isNicknameTaken(reviews, nickname, excludeId);
        return res.json({
            available: !taken,
            message: taken ? DUPLICATE_NICKNAME_MESSAGE : ''
        });
    });

    // EDIT: inline edit via AJAX, with no separate edit page
    router.put('/api/player/:playerId/reviews/:reviewId', saveReview);

    // DELETE: handles both the HTML route and the AJAX route
    async function deleteReviewHandler(req, res) {
        const { playerId, reviewId } = req.params;
        const api = isApiRequest(req);

        // The player must exist
        const player = await store.getPlayer(playerId);
        if (!player) {
            return api
                ? res.status(404).json({ error: 'El jugador solicitado no existe.' })
                : renderPlayerNotFound(res);
        }

        // Deletes the review
        const deleted = await store.deleteReview(playerId, reviewId);
        if (!deleted) {
            return api
                ? res.status(404).json({ error: 'La reseña solicitada no existe o ya se ha borrado.' })
                : renderReviewNotFound(res, playerId);
        }

        const message = 'La reseña se ha borrado correctamente.';
        // AJAX: the client removes the card from the page
        if (api) return res.json({ message });
        return renderConfirmation(res, {
            title: 'Reseña borrada',
            message,
            backUrl: playerUrl(playerId),
            backLabel: 'Volver al jugador'
        });
    }
    router.post('/player/:playerId/reviews/:reviewId/delete', deleteReviewHandler);
    router.delete('/api/player/:playerId/reviews/:reviewId', deleteReviewHandler);

    return router;
};
