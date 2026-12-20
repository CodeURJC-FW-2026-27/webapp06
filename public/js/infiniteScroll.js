// Infinite scroll on the home page: loads the next page of players when the sentinel is visible.
(() => {
    const playerList = document.getElementById('player-list');
    if (!playerList) return; // No players: nothing to load

    const cardTemplate = document.getElementById('player-card-template');
    const spinner = document.getElementById('player-list-spinner');
    const sentinel = document.getElementById('player-list-sentinel');

    // Reads the active filters and the pagination state from data-* attributes
    const { search, position } = playerList.dataset;
    let nextPage = Number(playerList.dataset.nextPage);
    let hasMore = playerList.dataset.hasMore === 'true';
    let loading = false;

    // Builds the URL of the next page with the active filters.
    function nextPageUrl() {
        const params = new URLSearchParams({ page: nextPage });
        if (search) params.set('search', search);
        if (position) params.set('position', position);
        return `/api/players?${params}`;
    }

    // Creates a player card from the HTML template and fills its data.
    function createPlayerCard({ id, player_name, image, image_url }) {
        const card = cardTemplate.content.cloneNode(true);
        card.querySelector('[data-card-link]').href = `/player/${encodeURIComponent(id)}`;
        const img = card.querySelector('[data-card-image]');
        img.src = image_url || (image ? `/uploads/${encodeURIComponent(image)}` : '/img/player-placeholder.svg');
        img.alt = player_name;
        card.querySelector('[data-card-name]').textContent = player_name;
        return card;
    }

    // Requests the next page and appends its cards to the list.
    async function loadNextPage() {
        if (loading || !hasMore) return; // Already loading or no more pages
        loading = true;
        setSpinnerVisible(spinner, true);

        try {
            const data = await fetchJson(nextPageUrl());
            playerList.append(...data.players.map(createPlayerCard));
            nextPage = data.page + 1;
            hasMore = data.hasMore;
        } catch (error) {
            // Stops requesting on error to avoid repeating it while the sentinel is visible
            hasMore = false;
            showErrorModal('No se han podido cargar más jugadores.', [error.message]);
        } finally {
            loading = false;
            setSpinnerVisible(spinner, false);
        }

        if (!hasMore) {
            observer.disconnect(); // No more pages: stop watching
        } else {
            // Re-observes the sentinel in case it is still visible after adding cards
            observer.unobserve(sentinel);
            observer.observe(sentinel);
        }
    }

    // Calls loadNextPage when the sentinel enters the viewport.
    const observer = new IntersectionObserver(
        (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) loadNextPage();
        },
        { rootMargin: '0px 0px 200px 0px' }
    );

    if (hasMore) observer.observe(sentinel);
})();
