/**
 * routes/reviewRouter.js – Reviews of a player (secondary entity, LaLiga
 * Card Review). They are listed, and created, on the player's detail page.
 *
 * HTML routes:
 *   POST /player/:playerId/reviews                    create a review
 *   GET  /player/:playerId/reviews/:reviewId/edit     form to edit a review
 *   POST /player/:playerId/reviews/:reviewId/edit     update a review
 *   POST /player/:playerId/reviews/:reviewId/delete   delete a review
 *
 * API routes (JSON answers, used by the AJAX scripts):
 *   GET    /api/player/:playerId/reviews/check-nickname  validate a nickname (optional ?excludeId)
 *   POST   /api/player/:playerId/reviews                 validate and create
 *   PUT    /api/player/:playerId/reviews/:reviewId       validate and update
 *   DELETE /api/player/:playerId/reviews/:reviewId       delete a review
 *
 * Creating and editing share the form fields (partials/reviewFields.html)
 * and the handler that validates and saves the data (saveReview).
 */

const express = require('express');
const {
    DUPLICATE_NICKNAME_MESSAGE,
    REVIEW_LIMITS,
    isNicknameTaken,
    todayISO,
    validateReview
} = require('../utils/validator');
const {
    playerUrl,
    ratingOptions,
    renderConfirmation,
    renderError,
    renderPlayerNotFound,
    toPlayerView,
    toReviewView
} = require('../utils/viewHelpers');

const reviewFormUrl = (playerId, reviewId) => `/player/${playerId}/reviews/${reviewId}/edit`;

/** AJAX requests (/api/...) receive JSON answers instead of HTML pages. */
const isApiRequest = (req) => req.originalUrl.startsWith('/api/');

function renderReviewNotFound(res, playerId) {
    return renderError(res, {
        status: 404,
        title: 'Reseña no encontrada',
        message: 'La reseña solicitada no existe.',
        backUrl: playerUrl(playerId),
        backLabel: 'Volver al jugador'
    });
}

/**
 * @param {ReturnType<import('../store').createStore>} store
 * @returns {import('express').Router}
 */
module.exports = function createReviewRouter(store) {
    const router = express.Router();

    /**
     * Creates (POST /player/:playerId/reviews, POST /api/player/:playerId/reviews)
     * or updates (POST /player/:playerId/reviews/:reviewId/edit,
     * PUT /api/player/:playerId/reviews/:reviewId) a review.
     */
    async function saveReview(req, res) {
        const { playerId, reviewId } = req.params;
        const api = isApiRequest(req); // true for the AJAX routes: answer with JSON
        const player = await store.getPlayer(playerId);
        if (!player) {
            return api
                ? res.status(404).json({ error: 'El jugador solicitado no existe.' })
                : renderPlayerNotFound(res);
        }

        const existingReview = reviewId ? await store.getReview(playerId, reviewId) : null;
        if (reviewId && !existingReview) {
            return api
                ? res.status(404).json({ error: 'La reseña solicitada no existe.' })
                : renderReviewNotFound(res, playerId);
        }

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
                backLabel: 'Volver al jugador',
                retryUrl: existingReview ? reviewFormUrl(playerId, reviewId) : null
            });
        }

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
        // AJAX: the client adds the review to the list without reloading the page
        if (api) {
            return res.status(existingReview ? 200 : 201).json({
                message,
                review: toReviewView(review)
            });
        }
        return renderConfirmation(res, {
            title: existingReview ? 'Reseña editada' : 'Reseña creada',
            message,
            backUrl: playerUrl(playerId),
            backLabel: 'Volver al jugador'
        });
    }

    // CREATE (the form is on the player's detail page) ---------------------
    // The page form uses the HTML route; the AJAX script uses the /api/ route
    // (both share saveReview, which answers JSON for /api/).
    router.post('/player/:playerId/reviews', saveReview);
    router.post('/api/player/:playerId/reviews', saveReview);

    // AJAX validation: says if a nickname is free for this player's reviews.
    // Used by public/js/reviewCreate.js and public/js/reviewEdit.js when the
    // nickname field loses focus and before sending the form. Passing
    // ?excludeId=<reviewId> ignores the review currently being edited.
    router.get('/api/player/:playerId/reviews/check-nickname', async (req, res) => {
        const player = await store.getPlayer(req.params.playerId);
        if (!player) return res.status(404).json({ error: 'El jugador solicitado no existe.' });

        const nickname = typeof req.query.nickname === 'string' ? req.query.nickname.trim() : '';
        const excludeId = typeof req.query.excludeId === 'string' ? req.query.excludeId.trim() || null : null;
        const reviews = await store.getReviews(req.params.playerId);
        // Same duplicate rule and message as the server validation on create/edit
        const taken = nickname !== '' && isNicknameTaken(reviews, nickname, excludeId);
        return res.json({
            available: !taken,
            message: taken ? DUPLICATE_NICKNAME_MESSAGE : ''
        });
    });

    // EDIT -----------------------------------------------------------------
    router.get('/player/:playerId/reviews/:reviewId/edit', async (req, res) => {
        const { playerId, reviewId } = req.params;
        const player = await store.getPlayer(playerId);
        if (!player) return renderPlayerNotFound(res);
        const review = await store.getReview(playerId, reviewId);
        if (!review) return renderReviewNotFound(res, playerId);

        return res.render('reviewForm', {
            player: toPlayerView(player),
            review: toReviewView(review),
            action: reviewFormUrl(playerId, reviewId),
            cancelUrl: playerUrl(playerId),
            ratings: ratingOptions(review.rating),
            limits: REVIEW_LIMITS,
            today: todayISO()
        });
    });
    router.post('/player/:playerId/reviews/:reviewId/edit', saveReview);
    router.put('/api/player/:playerId/reviews/:reviewId', saveReview);

    // DELETE ---------------------------------------------------------------
    // HTML route (no JavaScript) and AJAX route share deleteReviewHandler,
    // which answers JSON for /api/ requests.
    async function deleteReviewHandler(req, res) {
        const { playerId, reviewId } = req.params;
        const api = isApiRequest(req);
        const player = await store.getPlayer(playerId);
        if (!player) {
            return api
                ? res.status(404).json({ error: 'El jugador solicitado no existe.' })
                : renderPlayerNotFound(res);
        }

        const deleted = await store.deleteReview(playerId, reviewId);
        if (!deleted) {
            return api
                ? res.status(404).json({ error: 'La reseña solicitada no existe o ya se ha borrado.' })
                : renderReviewNotFound(res, playerId);
        }

        const message = 'La reseña se ha borrado correctamente.';
        // AJAX: the client removes the review card from the page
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
