/**
 * src/router.js – Mounts every router of the application on one Express
 * Router: home (players list and infinite scroll), players and reviews.
 *
 * app.js calls createRouter(store) once and mounts the result with app.use().
 */

const express = require('express');
const createHomeRouter = require('./routes/homeRouter');
const createPlayerRouter = require('./routes/playerRouter');
const createReviewRouter = require('./routes/reviewRouter');

/**
 * @param {ReturnType<import('./store').createStore>} store
 * @returns {import('express').Router}
 */
module.exports = function createRouter(store) {
    const router = express.Router();
    router.use(createHomeRouter(store));
    router.use(createPlayerRouter(store));
    router.use(createReviewRouter(store));
    return router;
};
