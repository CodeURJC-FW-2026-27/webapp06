'use strict';

/**
 * Validation rules for the secondary entity (LaLiga Card Review).
 *
 * This is a pure function (without database or Express access) so it can be
 * reused for both review creation and editing.
 *
 * Entity attributes: nickname, review_date, opinion, and rating.
 * The `nickname` must be unique for each player.
 */

const LIMITS = Object.freeze({
    NICKNAME_MIN: 2,
    NICKNAME_MAX: 30,
    OPINION_MIN: 10,
    OPINION_MAX: 500,
    RATING_MIN: 1,
    RATING_MAX: 5
});

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function todayISO(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Returns true if `value` is a real date in YYYY-MM-DD format. */
function isValidISODate(value) {
    const match = ISO_DATE.exec(value);
    if (!match) return false;
    const [, y, m, d] = match.map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function asTrimmedString(value) {
    return typeof value === 'string' ? value.trim() : '';
}

/**
 * Validates and normalizes review data.
 *
 * @param {object} input Form body (req.body).
 * @param {object} [options]
 * @param {Array<{id?: string, _id?: *, nickname: string}>} [options.existingReviews]
 *        Existing reviews for the player, used to check for duplicate nicknames.
 * @param {string} [options.excludeId] Review ID being edited, excluded from comparison.
 * @param {Date} [options.now] Current date, injectable for tests.
 * @returns {{valid: boolean, errors: string[], fieldErrors: object, values: object}}
 *          `values` contains normalized data, or the submitted values to re-render
 *          if validation fails.
 */
function validateReview(input, options = {}) {
    const { existingReviews = [], excludeId = null, now = new Date() } = options;
    const body = input || {};

    const values = {
        nickname: asTrimmedString(body.nickname),
        review_date: asTrimmedString(body.review_date),
        opinion: asTrimmedString(body.opinion),
        rating: asTrimmedString(body.rating)
    };

    const fieldErrors = {};

    // nickname: required, bounded length, and unique for the player
    if (!values.nickname) {
        fieldErrors.nickname = 'El nombre de usuario es obligatorio.';
    } else if (values.nickname.length < LIMITS.NICKNAME_MIN || values.nickname.length > LIMITS.NICKNAME_MAX) {
        fieldErrors.nickname =
            `El nombre de usuario debe tener entre ${LIMITS.NICKNAME_MIN} y ${LIMITS.NICKNAME_MAX} caracteres.`;
    } else {
        const wanted = values.nickname.toLowerCase();
        const repeated = existingReviews.some((review) => {
            const id = String(review.id ?? review._id ?? '');
            if (excludeId !== null && id === String(excludeId)) return false;
            return asTrimmedString(review.nickname).toLowerCase() === wanted;
        });
        if (repeated) {
            fieldErrors.nickname = 'Ya existe una reseña con ese nombre de usuario para este jugador.';
        }
    }

    // review_date: required, a real date, and not in the future
    if (!values.review_date) {
        fieldErrors.review_date = 'La fecha de la reseña es obligatoria.';
    } else if (!isValidISODate(values.review_date)) {
        fieldErrors.review_date = 'La fecha de la reseña no es válida.';
    } else if (values.review_date > todayISO(now)) {
        fieldErrors.review_date = 'La fecha de la reseña no puede ser futura.';
    }

    // opinion: required and bounded in length
    if (!values.opinion) {
        fieldErrors.opinion = 'La reseña es obligatoria.';
    } else if (values.opinion.length < LIMITS.OPINION_MIN || values.opinion.length > LIMITS.OPINION_MAX) {
        fieldErrors.opinion =
            `La reseña debe tener entre ${LIMITS.OPINION_MIN} y ${LIMITS.OPINION_MAX} caracteres.`;
    }

    // rating: required integer between 1 and 5
    if (!values.rating) {
        fieldErrors.rating = 'La puntuación es obligatoria.';
    } else {
        const rating = Number(values.rating);
        if (!Number.isInteger(rating) || rating < LIMITS.RATING_MIN || rating > LIMITS.RATING_MAX) {
            fieldErrors.rating =
                `La puntuación debe ser un número entero entre ${LIMITS.RATING_MIN} y ${LIMITS.RATING_MAX}.`;
        }
    }

    const errors = Object.values(fieldErrors);
    const valid = errors.length === 0;

    if (valid) {
        values.rating = Number(values.rating);
    }

    return { valid, errors, fieldErrors, values };
}

// ---------------------------------------------------------------------------
// Validation rules for the main entity (LaLiga Player).
// ---------------------------------------------------------------------------

const PLAYER_LIMITS = Object.freeze({
    NAME_MIN: 2,
    NAME_MAX: 80,
    TEAM_MIN: 2,
    TEAM_MAX: 60,
    LEAGUE_MIN: 2,
    LEAGUE_MAX: 60,
    PHOTOGRAPHER_MIN: 2,
    PHOTOGRAPHER_MAX: 80,
    DESCRIPTION_MIN: 20,
    DESCRIPTION_MAX: 2000,
    PRICE_MIN: 0,
    PRICE_MAX: 999_999_999,
    /** Minimum reasonable age in years. */
    AGE_MIN: 15,
    /** Maximum reasonable age in years. */
    AGE_MAX: 55,
    IMAGE_MAX_BYTES: 5 * 1024 * 1024
});

/** Valid player positions. */
const VALID_POSITIONS = Object.freeze([
    'portero', 'defensa', 'centrocampista', 'delantero'
]);

/** Checks whether the first letter is uppercase, including accented Unicode letters. */
function startsWithUppercase(value) {
    return /^\p{Lu}/u.test(value);
}

/**
 * Calculates age in completed years using calendar date comparison.
 * This is more accurate than dividing milliseconds by 365.25; a player
 * turning 15 today must be considered 15, not 14.
 *
 * @param {string} isoDate Date in "YYYY-MM-DD" format, already validated by isValidISODate.
 * @param {Date} now Current date.
 * @returns {number}
 */
function ageInYears(isoDate, now) {
    const [year, month, day] = isoDate.split('-').map(Number);
    let age = now.getFullYear() - year;
    const monthDiff = now.getMonth() + 1 - month;
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < day)) {
        age -= 1;
    }
    return age;
}

/**
 * Validates the length and initial uppercase letter of a generic text field.
 *
 * @param {string} value Value already trimmed.
 * @param {string} label Human-readable field name for error messages.
 * @param {number} min Minimum length.
 * @param {number} max Maximum length.
 * @returns {string|null} Error message, or null when valid.
 */
function validateTextField(value, label, min, max) {
    if (!value) {
        return `${label} es obligatorio.`;
    }
    if (value.length < min || value.length > max) {
        return `${label} debe tener entre ${min} y ${max} caracteres.`;
    }
    if (!startsWithUppercase(value)) {
        return `${label} debe empezar por mayúscula.`;
    }
    return null;
}

/**
 * Checks whether a player name is already in use, ignoring case and an optional
 * player ID being edited.
 * @param {string} name Player name to check.
 * @param {Array<{id?: string, _id?: *, player_name: string}>} existingPlayers Existing players.
 * @param {string|null} excludeId Player ID to exclude.
 * @returns {boolean}
 */
function playerNameExists(name, existingPlayers = [], excludeId = null) {
    const wanted = asTrimmedString(name).toLowerCase();
    if (!wanted) return false;

    return existingPlayers.some((player) => {
        const id = String(player.id ?? player._id ?? '');
        if (excludeId !== null && id === String(excludeId)) return false;
        return asTrimmedString(player.player_name).toLowerCase() === wanted;
    });
}

/**
 * Validates and normalizes player data.
 *
 * This is a pure function (without database or Express access) so it can be
 * reused for both player creation and editing.
 *
 * @param {object} input Form body (req.body).
 * @param {object} [options]
 * @param {Array<{id?: string, _id?: *, player_name: string}>} [options.existingPlayers]
 *        Existing players, used to check for duplicate names.
 * @param {string} [options.excludeId] Player ID being edited, excluded from comparison.
 * @param {Date} [options.now] Current date, injectable for tests.
 * @returns {{valid: boolean, errors: string[], fieldErrors: object, values: object}}
 */
function validatePlayer(input, options = {}) {
    const { existingPlayers = [], excludeId = null, now = new Date() } = options;
    const body = input || {};

    const values = {
        player_name: asTrimmedString(body.player_name),
        team: asTrimmedString(body.team),
        league: asTrimmedString(body.league),
        photographer: asTrimmedString(body.photographer),
        position: asTrimmedString(body.position).toLowerCase(),
        date_of_birth: asTrimmedString(body.date_of_birth),
        price: asTrimmedString(body.price),
        description: asTrimmedString(body.description)
    };

    const fieldErrors = {};

    // player_name: required, bounded length, initial uppercase, and unique
    const nameErr = validateTextField(
        values.player_name, 'El nombre del jugador',
        PLAYER_LIMITS.NAME_MIN, PLAYER_LIMITS.NAME_MAX
    );
    if (nameErr) {
        fieldErrors.player_name = nameErr;
    } else if (playerNameExists(values.player_name, existingPlayers, excludeId)) {
        fieldErrors.player_name = 'Ya existe un jugador con ese nombre.';
    }

    // team: required, bounded length, and initial uppercase
    const teamErr = validateTextField(
        values.team, 'El equipo',
        PLAYER_LIMITS.TEAM_MIN, PLAYER_LIMITS.TEAM_MAX
    );
    if (teamErr) fieldErrors.team = teamErr;

    // league: required, bounded length, and initial uppercase
    const leagueErr = validateTextField(
        values.league, 'El nombre de la liga',
        PLAYER_LIMITS.LEAGUE_MIN, PLAYER_LIMITS.LEAGUE_MAX
    );
    if (leagueErr) fieldErrors.league = leagueErr;

    // photographer: required, bounded length, and initial uppercase
    const photoErr = validateTextField(
        values.photographer, 'El fotógrafo',
        PLAYER_LIMITS.PHOTOGRAPHER_MIN, PLAYER_LIMITS.PHOTOGRAPHER_MAX
    );
    if (photoErr) fieldErrors.photographer = photoErr;

    // position: required and restricted to the supported options
    if (!values.position) {
        fieldErrors.position = 'La posición es obligatoria.';
    } else if (!VALID_POSITIONS.includes(values.position)) {
        fieldErrors.position =
            `La posición debe ser una de: ${VALID_POSITIONS.join(', ')}.`;
    }

    // date_of_birth: real date, not in the future, and within a reasonable age range
    if (!values.date_of_birth) {
        fieldErrors.date_of_birth = 'La fecha de nacimiento es obligatoria.';
    } else if (!isValidISODate(values.date_of_birth)) {
        fieldErrors.date_of_birth = 'La fecha de nacimiento no es válida.';
    } else {
        const today = todayISO(now);
        if (values.date_of_birth > today) {
            fieldErrors.date_of_birth = 'La fecha de nacimiento no puede ser futura.';
        } else {
            // Check the reasonable age range.
            const age = ageInYears(values.date_of_birth, now);
            if (age < PLAYER_LIMITS.AGE_MIN) {
                fieldErrors.date_of_birth =
                    `El jugador debe tener al menos ${PLAYER_LIMITS.AGE_MIN} años.`;
            } else if (age > PLAYER_LIMITS.AGE_MAX) {
                fieldErrors.date_of_birth =
                    `El jugador no puede tener más de ${PLAYER_LIMITS.AGE_MAX} años.`;
            }
        }
    }

    // price: integer within the supported range
    if (values.price === '') {
        fieldErrors.price = 'El precio es obligatorio.';
    } else {
        const price = Number(values.price);
        if (!Number.isFinite(price) || !Number.isInteger(price)) {
            fieldErrors.price = 'El precio debe ser un número entero.';
        } else if (price < PLAYER_LIMITS.PRICE_MIN || price > PLAYER_LIMITS.PRICE_MAX) {
            fieldErrors.price =
                `El precio debe estar entre ${PLAYER_LIMITS.PRICE_MIN} y ${PLAYER_LIMITS.PRICE_MAX}.`;
        }
    }

    // description: required and bounded in length
    if (!values.description) {
        fieldErrors.description = 'La descripción es obligatoria.';
    } else if (
        values.description.length < PLAYER_LIMITS.DESCRIPTION_MIN ||
        values.description.length > PLAYER_LIMITS.DESCRIPTION_MAX
    ) {
        fieldErrors.description =
            `La descripción debe tener entre ${PLAYER_LIMITS.DESCRIPTION_MIN} y ${PLAYER_LIMITS.DESCRIPTION_MAX} caracteres.`;
    }

    const errors = Object.values(fieldErrors);
    const valid = errors.length === 0;

    if (valid) {
        values.price = Number(values.price);
    }

    return { valid, errors, fieldErrors, values };
}

/**
 * Validates an image file uploaded by Multer.
 *
 * @param {object} file Multer file object (req.file).
 * @returns {{valid: boolean, error: string|null}}
 */
function validateImageFile(file) {
    if (!file) {
        return { valid: false, error: 'La imagen es obligatoria.' };
    }
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
        return { valid: false, error: 'El archivo debe ser una imagen.' };
    }
    if (file.size > PLAYER_LIMITS.IMAGE_MAX_BYTES) {
        const mb = (PLAYER_LIMITS.IMAGE_MAX_BYTES / (1024 * 1024)).toFixed(0);
        return { valid: false, error: `La imagen no puede superar los ${mb} MB.` };
    }
    return { valid: true, error: null };
}

module.exports = {
    validateReview,
    isValidISODate,
    LIMITS,
    validatePlayer,
    playerNameExists,
    PLAYER_LIMITS,
    VALID_POSITIONS,
    validateImageFile
};
