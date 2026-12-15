/**
 * public/js/infiniteScroll.js – Infinite scroll of the home page.
 *
 * The server renders the first page of players. When the user scrolls down
 * and the sentinel element below the grid becomes visible, the next page is
 * requested with AJAX (GET /api/players), keeping the active search and
 * position filters, and its cards are appended to the grid. A spinner is
 * shown while each page is loading.
 *
 * Uses fetchJson, setSpinnerVisible and showErrorModal from /js/ui.js.
 */

(() => {
    const playerList = document.getElementById('player-list');
    if (!playerList) return; // no players: nothing to load

    const cardTemplate = document.getElementById('player-card-template');
    const spinner = document.getElementById('player-list-spinner');
    const sentinel = document.getElementById('player-list-sentinel');

    const { search, position } = playerList.dataset;
    let nextPage = Number(playerList.dataset.nextPage);
    let hasMore = playerList.dataset.hasMore === 'true';
    let loading = false;

    /** URL of the next page, with the active filters (empty ones are skipped). */
    function nextPageUrl() {
        const params = new URLSearchParams({ page: nextPage });
        if (search) params.set('search', search);
        if (position) params.set('position', position);
        return `/api/players?${params}`;
    }

    /** Card of a player, cloned from the same partial the server renders. */
    function createPlayerCard({ id, player_name, image, image_url }) {
        const card = cardTemplate.content.cloneNode(true);
        card.querySelector('[data-card-link]').href = `/player/${encodeURIComponent(id)}`;
        const img = card.querySelector('[data-card-image]');
        img.src = image_url || (image ? `/uploads/${encodeURIComponent(image)}` : '/assets/player-placeholder.svg');
        img.alt = player_name;
        card.querySelector('[data-card-name]').textContent = player_name;
        return card;
    }

    async function loadNextPage() {
        if (loading || !hasMore) return;
        loading = true;
        setSpinnerVisible(spinner, true);

        try {
            const data = await fetchJson(nextPageUrl());
            playerList.append(...data.players.map(createPlayerCard));
            nextPage = data.page + 1;
            hasMore = data.hasMore;
        } catch (error) {
            // Stop on error, so a failing server is not requested again and
            // again while the sentinel stays visible.
            hasMore = false;
            showErrorModal('No se han podido cargar más jugadores.', [error.message]);
        } finally {
            loading = false;
            setSpinnerVisible(spinner, false);
        }

        if (!hasMore) {
            observer.disconnect();
        } else {
            // The observer only reports changes: if the sentinel is still
            // visible after adding the cards (tall screens), observing it again
            // reports it once more and the next page is loaded.
            observer.unobserve(sentinel);
            observer.observe(sentinel);
        }
    }

    // Starts loading a little before the sentinel reaches the viewport.
    const observer = new IntersectionObserver(
        (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) loadNextPage();
        },
        { rootMargin: '0px 0px 200px 0px' }
    );

    if (hasMore) observer.observe(sentinel);
})();
