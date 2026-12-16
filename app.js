'use strict';

/**
 * app.js – Express server entry point for LEAGUES MARKET.
 *
 * Configures:
 *   - Mustache as the view engine (views/ directory, partials/ subdirectory).
 *   - Static files served from the project root (css/, js/, images/, assets/).
 *   - URL-encoded body parsing for form submissions.
 *   - MongoDB connection + seed on first run.
 *   - Main-entity player form and home-page routers (Persons 2 and 1).
 *
 * The player detail router (Person 3) and secondary-entity router (Person 4)
 * are not mounted here because they depend on store methods that are not yet
 * implemented. See the integration note below.
 */

const express = require('express');
const mustacheExpress = require('mustache-express');
const path = require('path');

const { connectDB } = require('./db');
const { seedIfEmpty } = require('./seed');
const createMainRouter = require('./routes/mainRouter');
const createPlayerRouter = require('./routes/playerRouter');

const PORT = process.env.PORT || 3000;
const app = express();

// --- View engine -----------------------------------------------------------
app.engine('mustache', mustacheExpress(
    path.join(__dirname, 'views', 'partials') // partials directory
));
app.set('view engine', 'mustache');
app.set('views', path.join(__dirname, 'views'));

// --- Static assets ----------------------------------------------------------
// Redirect /index.html to / so the dynamic template is always served.
app.get('/index.html', (req, res) => {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(301, `/${qs}`);
});

// Serve CSS, JS, images and other static files from the project root so that
// existing paths like /css/styles.css, /images/..., /assets/favicon.ico work.
// Disable default 'index.html' serving so that the dynamic GET / route in mainRouter is not shadowed.
app.use(express.static(path.join(__dirname), { index: false }));

// --- Body parser (form data) ------------------------------------------------
app.use(express.urlencoded({ extended: false }));

// --- Start ------------------------------------------------------------------
(async () => {
    try {
        const db = await connectDB();
        await seedIfEmpty(db);

        // Player form routes are mounted before the home-page router.
        app.use(createPlayerRouter(db));

        // Person 1 – home page, search, pagination
        app.use(createMainRouter(db));

        /*
         * INTEGRATION NOTE – Store-backed Detail and Secondary Routers
         * -------------------------------------------------------------
         * Person 3 (playerDetailRouter / mainRouter(store)) and Person 4
         * (secondaryRouter) export router factories that require a
         * `store` data-access adapter implementing:
         *   - getPlayers()
         *   - getPlayer(playerId)
         *   - addPlayer(player)
         *   - updatePlayer(playerId, player)
         *   - deletePlayer(playerId)
         *   - deleteReviewsByPlayer(playerId)
         *   - getPlayerByImage(imagePath, excludeId)
         *   - getReviews(playerId)
         *   - getReview(playerId, reviewId)
         *   - addReview(playerId, review)
         *   - updateReview(playerId, reviewId, f)
         *   - deleteReview(playerId, reviewId)
         *
         * Since those store methods are not implemented yet, mounting them with incomplete
         * dependencies or fake stubs is strictly avoided. Once a store module is created:
         *
         *   app.use(require('./routes/playerDetailRouter')(store));
         *   app.use(require('./routes/secondaryRouter')(store));
         */

        app.listen(PORT, () => {
            console.log(`LEAGUES MARKET listening on http://localhost:${PORT}`);
        });
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
})();
