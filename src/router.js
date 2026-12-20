// Groups the home, player and review routers into one Express router.
const express = require('express');
const createHomeRouter = require('./routes/homeRouter');
const createPlayerRouter = require('./routes/playerRouter');
const createReviewRouter = require('./routes/reviewRouter');

// Creates the router that app.js mounts with app.use().
module.exports = function createRouter(store) {
    const router = express.Router();
    router.use(createHomeRouter(store));   // Home page and /api/players
    router.use(createPlayerRouter(store));  // Players
    router.use(createReviewRouter(store));  // Reviews
    return router;
};
