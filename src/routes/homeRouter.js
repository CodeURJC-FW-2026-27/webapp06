/**
 * routes/homeRouter.js – Home page: the list of players (main entity).
 *
 * Routes:
 *   GET /              renders the first page of players (server side)
 *   GET /api/players   next pages of players as JSON, for the infinite scroll
 *
 * Both routes support:
 *   - pagination, 6 players per page (?page=N),
 *   - search by player name, ignoring case and accents (?search=...),
 *   - filtering by position, the category of a player (?position=...).
 * The home page passes the active filters to the browser, so the pages
 * loaded by the infinite scroll keep them.
 */

const express = require('express');
const { POSITIONS } = require('../utils/validator');
const { categoryLinks, homeUrl, playerImageUrl, toPlayerView } = require('../utils/viewHelpers');

const PLAYERS_PER_PAGE = 6;

/** Query-string parameter as a trimmed string ('' if missing or repeated). */
function queryText(value) {
    return typeof value === 'string' ? value.trim() : '';
}

/** Search, position and page requested in the query string, already sanitized. */
function listQuery(query) {
    const requestedPosition = queryText(query.position);
    return {
        search: queryText(query.search),
        position: POSITIONS.some((p) => p.value === requestedPosition) ? requestedPosition : '',
        page: Number.parseInt(queryText(query.page), 10) || 1
    };
}

/**
 * @param {ReturnType<import('../store').createStore>} store
 * @returns {import('express').Router}
 */
module.exports = function createHomeRouter(store) {
    const router = express.Router();

    /** One page of players matching the filters, plus whether more pages exist. */
    async function loadPlayersPage({ search, position, page }) {
        const { players, currentPage, totalPages } = await store.getPlayersPage({
            search,
            position,
            page,
            pageSize: PLAYERS_PER_PAGE
        });
        // getPlayersPage clamps the page to the last one, so a page past the
        // end would repeat the last players: return an empty page instead.
        const pastTheEnd = page > totalPages;
        return {
            players: pastTheEnd ? [] : players,
            currentPage,
            hasMore: !pastTheEnd && currentPage < totalPages
        };
    }

    // Home page: always the first page; the following ones are loaded by
    // public/js/infiniteScroll.js through GET /api/players.
    router.get('/', async (req, res) => {
        const { search, position } = listQuery(req.query);
        const { players, hasMore } = await loadPlayersPage({ search, position, page: 1 });

        res.render('index', {
            players: players.map(toPlayerView),
            hasPlayers: players.length > 0,
            hasMore,
            nextPage: 2,
            // Shared header: current filters and category buttons.
            search,
            position,
            categories: categoryLinks(search, position),
            allActive: !position,
            allUrl: homeUrl({ search })
        });
    });

    // Infinite scroll: only the fields a player card needs.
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
