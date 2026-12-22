// Prepares view data (dates, prices, options...) and renders confirmation and error pages.
const { POSITIONS, REVIEW_LIMITS } = require('./validator');

// Image shown when a player has no photo.
const DEFAULT_PLAYER_IMAGE = '/img/player-placeholder.svg';

// Public URL of a player image, or the placeholder when there is none.
function playerImageUrl(image) {
    return image ? `/uploads/${encodeURIComponent(image)}` : DEFAULT_PLAYER_IMAGE;
}

// Converts "2001-05-04" to "04/05/2001" and leaves other values unchanged.
function formatDate(isoDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate ?? ''));
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(isoDate ?? '');
}

// Formats a price with dots: 79000000 -> "79.000.000".
function formatPrice(price) {
    return String(price ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Returns the detail page URL of a player.
function playerUrl(playerId) {
    return `/player/${playerId}`;
}

// Builds the home URL with the given filters, skipping empty ones.
function homeUrl(params = {}) {
    const query = new URLSearchParams(
        Object.entries(params).filter(([, value]) => value)
    ).toString();
    return query ? `/?${query}` : '/';
}

// Adds view fields to a player: text id, image URL and readable date and price.
function toPlayerView(player) {
    return {
        ...player,
        id: String(player._id),
        hasImage: Boolean(player.image),
        image_url: playerImageUrl(player.image),
        date_of_birth_label: formatDate(player.date_of_birth),
        price_label: formatPrice(player.price)
    };
}

// Adds view fields to a review: text id, readable date and "4/5" rating.
function toReviewView(review) {
    return {
        ...review,
        id: String(review._id),
        date_label: formatDate(review.review_date),
        rating_label: `${review.rating}/${REVIEW_LIMITS.RATING_MAX}`
    };
}

// Builds the category buttons of the header, keeping the current search.
function categoryLinks(search = '', activePosition = '') {
    return POSITIONS.map(({ value, label }) => ({
        label,
        url: homeUrl({ position: value, search }),
        active: value === activePosition
    }));
}

// Builds the position options of the player form select.
function positionOptions(selected) {
    return POSITIONS.map(({ value }) => ({ value, selected: value === selected }));
}

const RATING_LABELS = ['Mala', 'Regular', 'Buena', 'Muy buena', 'Excelente'];

// Builds the rating options of the review form select.
function ratingOptions(selected) {
    return RATING_LABELS.map((label, i) => ({
        value: i + 1,
        label: `${i + 1} - ${label}`,
        selected: String(selected) === String(i + 1)
    }));
}

// True for fetch or /api/ requests, which expect JSON answers instead of a page.
function isApiRequest(req) {
    return req.path.startsWith('/api/') ||
        (req.get('accept') || '').includes('application/json');
}

// Renders the confirmation page shown after creating, editing or deleting.
function renderConfirmation(res, { title, message, backUrl = '/', backLabel = 'Volver a la página principal' }) {
    return res.render('confirmation', { title, message, backUrl, backLabel });
}

// Renders the error page with an optional list of errors and retry link.
function renderError(res, {
    status = 400,
    title = 'Error',
    message,
    errors = [],
    backUrl = '/',
    backLabel = 'Volver a la página principal',
    retryUrl = null
}) {
    return res.status(status).render('error', {
        title,
        message,
        errors,
        hasErrors: errors.length > 0,
        backUrl,
        backLabel,
        retryUrl
    });
}

// Renders the 404 error page for a missing player.
function renderPlayerNotFound(res) {
    return renderError(res, {
        status: 404,
        title: 'Jugador no encontrado',
        message: 'El jugador solicitado no existe.'
    });
}

module.exports = {
    DEFAULT_PLAYER_IMAGE,
    categoryLinks,
    homeUrl,
    isApiRequest,
    playerImageUrl,
    playerUrl,
    positionOptions,
    ratingOptions,
    renderConfirmation,
    renderError,
    renderPlayerNotFound,
    toPlayerView,
    toReviewView
};
