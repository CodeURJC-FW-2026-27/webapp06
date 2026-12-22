'use strict';

const express = require('express');
const { ObjectId } = require('mongodb');
const { formatReview, ratingOptions } = require('./secondaryRouter');

/**
 * Rutas de la entidad principal (LaLiga Player): detalle.
 *
 * Se exporta una fábrica para no depender de cómo se implemente la base de
 * datos: quien monte la app le pasa un `store` con esta interfaz (todo async):
 *
 *   getPlayer(playerId)                    -> jugador | null
 *   getReviews(playerId)                   -> reseñas del jugador
 *
 * Uso en app.js:
 *   app.use(require('./routes/mainRouter')(store));
 *
 * Rutas:
 *   GET    /player/:id          detalle del jugador (también /item/:id)
 */

/**
 * Convierte una fecha a "15/01/2000". Acepta "YYYY-MM-DD", fechas ISO
 * completas y objetos Date (por si la capa de datos guarda Date en Mongo).
 */
function formatDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return formatDate(value.toISOString().slice(0, 10));
    }
    const iso = String(value ?? '').slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value ?? '');
}

/**
 * Comprueba que un string es un ObjectId válido de MongoDB.
 * @param {string} id
 * @returns {boolean}
 */
function isValidObjectId(id) {
    return ObjectId.isValid(id) && String(new ObjectId(id)) === String(id);
}

/**
 * Renderiza la vista de confirmación genérica.
 */
function renderConfirmation(res, { status = 200, ok, title, message, errors = [], backUrl, backLabel, retryUrl }) {
    return res.status(status).render('confirmation', {
        ok,
        title,
        message,
        errors,
        hasErrors: errors.length > 0,
        backUrl: backUrl || '/',
        backLabel: backLabel || 'Volver a la página principal',
        retryUrl
    });
}

/**
 * Renderiza la vista de error genérica.
 */
function renderError(res, { status = 500, title, message, errors = [], backUrl, backLabel, retryUrl }) {
    return res.status(status).render('error', {
        ok: false,
        title: title || 'Error',
        message,
        errors,
        hasErrors: errors.length > 0,
        backUrl: backUrl || '/',
        backLabel: backLabel || 'Volver a la página principal',
        retryUrl
    });
}

module.exports = function createMainRouter(store) {
    const router = express.Router();

    // Envuelve los handlers async para capturar cualquier excepción.
    const handle = (fn) => async (req, res) => {
        try {
            await fn(req, res);
        } catch (err) {
            console.error(err);
            renderError(res, {
                status: 500,
                title: 'Error del servidor',
                message: 'Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.'
            });
        }
    };

    // DETALLE --------------------------------------------------------------
    const detailHandler = handle(async (req, res) => {
        const { id } = req.params;

        if (!isValidObjectId(id)) {
            return renderError(res, {
                status: 404,
                title: 'No encontrado',
                message: 'El identificador del jugador no es válido.'
            });
        }

        const player = await store.getPlayer(id);
        if (!player) {
            return renderError(res, {
                status: 404,
                title: 'No encontrado',
                message: 'El jugador solicitado no existe.'
            });
        }

        const reviews = (await store.getReviews(id)).map(formatReview);

        return res.render('detail', {
            player: {
                ...player,
                id: String(player.id ?? player._id ?? id),
                date_of_birth_label: formatDate(player.date_of_birth)
            },
            reviews,
            ratings: ratingOptions(),
            values: {},
            today: new Date().toISOString().slice(0, 10)
        });
    });

    router.get('/player/:id', detailHandler);
    router.get('/item/:id', detailHandler);

    return router;
};
