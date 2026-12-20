// Home page: first page of players on the server and next pages as JSON for infinite scroll.
const express = require('express');
const { POSITIONS } = require('../utils/validator');
const { categoryLinks, homeUrl, playerImageUrl, toPlayerView } = require('../utils/viewHelpers');

const PLAYERS_PER_PAGE = 6;

// Returns a query parameter as trimmed text, or '' if missing or repeated.
function queryText(value) {
    return typeof value === 'string' ? value.trim() : '';
}

// Reads search, position and page from the URL and checks them.
function listQuery(query) {
    const requestedPosition = queryText(query.position);
    return {
        search: queryText(query.search),
        // Accepts only positions that exist
        position: POSITIONS.some((p) => p.value === requestedPosition) ? requestedPosition : '',
        page: Number.parseInt(queryText(query.page), 10) || 1
    };
}

// Creates the home router.
module.exports = function createHomeRouter(store) {
    const router = express.Router();

    // Loads one page of matching players and says if more pages exist.
    async function loadPlayersPage({ search, position, page }) {
        const { players, currentPage, totalPages } = await store.getPlayersPage({
            search,
            position,
            page,
            pageSize: PLAYERS_PER_PAGE
        });
        // A page past the end returns no players instead of repeating the last one
        const pastTheEnd = page > totalPages;
        return {
            players: pastTheEnd ? [] : players,
            currentPage,
            hasMore: !pastTheEnd && currentPage < totalPages
        };
    }

    // Home page: always the first page; the rest are loaded by infiniteScroll.js
    router.get('/', async (req, res) => {
        const { search, position } = listQuery(req.query);
        const { players, hasMore } = await loadPlayersPage({ search, position, page: 1 });

        res.render('index', {
            players: players.map(toPlayerView),
            hasPlayers: players.length > 0,
            hasMore,
            nextPage: 2,
            // Header data: active filters and category buttons
            search,
            position,
            categories: categoryLinks(search, position),
            allActive: !position,
            allUrl: homeUrl({ search })
        });
    });

    // Infinite scroll endpoint: only the fields a player card needs
    router.get('/api/players', async (req, res) => {
        const { players, currentPage, hasMore } = await loadPlayersPage(listQuery(req.query));

        res.json({
            players: players.map(({ _id, player_name, image }) => ({
                id: String(_id),
                player_name,
                image,
                image_url: playerImageUrl(image)
            })),
            page: currentPage,
            hasMore
        });
    });

    return router;
};
