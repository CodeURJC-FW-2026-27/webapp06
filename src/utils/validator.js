// Server-side validation of players and reviews with pure functions shared by create and edit.
const REVIEW_LIMITS = Object.freeze({
    NICKNAME_MIN: 2,
    NICKNAME_MAX: 30,
    OPINION_MIN: 10,
    OPINION_MAX: 500,
    RATING_MIN: 1,
    RATING_MAX: 5
});

// Limits for a player's fields and image.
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
    AGE_MIN: 15,
    AGE_MAX: 55,
    IMAGE_MAX_BYTES: 5 * 1024 * 1024
});

// Player positions: stored value and label of each category button.
const POSITIONS = Object.freeze([
    { value: 'Portero', label: 'Porteros' },
    { value: 'Defensa', label: 'Defensas' },
    { value: 'Centrocampista', label: 'Centrocampistas' },
    { value: 'Delantero', label: 'Delanteros' }
]);

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INTEGER = /^-?\d+$/;

// Returns today's local date as YYYY-MM-DD.
function todayISO(now = new Date()) {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Returns true if the text is a real calendar date written as YYYY-MM-DD.
function isValidISODate(value) {
    const match = ISO_DATE.exec(value);
    if (!match) return false;
    const [, year, month, day] = match.map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Returns the value as trimmed text, or '' if it is not a string.
function asTrimmedString(value) {
    return typeof value === 'string' ? value.trim() : '';
}

// Returns true if the first character is an uppercase letter.
function startsWithUppercase(value) {
    return /^\p{Lu}/u.test(value);
}

// Calculates age in completed years from a YYYY-MM-DD birth date.
function ageInYears(isoDate, now) {
    const [year, month, day] = isoDate.split('-').map(Number);
    let age = now.getFullYear() - year;
    const monthDiff = now.getMonth() + 1 - month;
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < day)) {
        age -= 1;
    }
    return age;
}

// Returns true if another element (ignoring excludeId) repeats value in field, ignoring case.
function isRepeated(elements, field, value, excludeId) {
    const wanted = value.toLowerCase();
    return elements.some((element) => {
        const id = String(element.id ?? element._id ?? '');
        if (excludeId != null && id === String(excludeId)) return false;
        return asTrimmedString(element[field]).toLowerCase() === wanted;
    });
}

// Returns the position whose value matches, ignoring case, or undefined.
function findPosition(value) {
    return POSITIONS.find((position) => position.value.toLowerCase() === value.toLowerCase());
}

// Returns true if another player already uses that name, ignoring case and the edited player.
function isPlayerNameTaken(existingPlayers, playerName, excludeId = null) {
    return isRepeated(existingPlayers, 'player_name', playerName, excludeId);
}

// Builds the "field is required" message with the right gender.
function requiredMessage(label) {
    return `${label} es ${label.startsWith('La ') ? 'obligatoria' : 'obligatorio'}.`;
}

// Checks that a required text has a length between min and max.
function checkText(value, label, min, max) {
    if (!value) return requiredMessage(label);
    if (value.length < min || value.length > max) {
        return `${label} debe tener entre ${min} y ${max} caracteres.`;
    }
    return null;
}

// Checks a required text that must also start with an uppercase letter.
function checkCapitalizedText(value, label, min, max) {
    return checkText(value, label, min, max)
        ?? (startsWithUppercase(value) ? null : `${label} debe empezar por mayúscula.`);
}

// Checks that a required integer is between min and max.
function checkInteger(value, label, min, max) {
    if (!value) return requiredMessage(label);
    const number = Number(value);
    if (!INTEGER.test(value) || number < min || number > max) {
        return `${label} debe ser un número entero entre ${min} y ${max}.`;
    }
    return null;
}

// Checks that a required YYYY-MM-DD date is real and not in the future.
function checkPastDate(value, label, now) {
    if (!value) return requiredMessage(label);
    if (!isValidISODate(value)) return `${label} no es válida.`;
    if (value > todayISO(now)) return `${label} no puede ser futura.`;
    return null;
}

// Checks that the player is between AGE_MIN and AGE_MAX years old.
function checkAge(isoDate, now) {
    const age = ageInYears(isoDate, now);
    if (age < PLAYER_LIMITS.AGE_MIN) return `El jugador debe tener al menos ${PLAYER_LIMITS.AGE_MIN} años.`;
    if (age > PLAYER_LIMITS.AGE_MAX) return `El jugador no puede tener más de ${PLAYER_LIMITS.AGE_MAX} años.`;
    return null;
}

// Checks that the position is required and is one of POSITIONS.
function checkPosition(value) {
    if (!value) return requiredMessage('La posición');
    return findPosition(value)
        ? null
        : `La posición debe ser una de: ${POSITIONS.map((position) => position.value).join(', ')}.`;
}

// Builds the common validation result with errors, field errors and values.
function buildResult(checks, values) {
    const fieldErrors = Object.fromEntries(Object.entries(checks).filter(([, message]) => message));
    const errors = Object.values(fieldErrors);
    return { valid: errors.length === 0, errors, fieldErrors, values };
}

// Message shown when the player already has a review with the same nickname.
const DUPLICATE_NICKNAME_MESSAGE = 'Ya existe una reseña con ese nombre de usuario para este jugador.';

// Returns true if another review of the player uses that nickname, ignoring case.
function isNicknameTaken(existingReviews, nickname, excludeId = null) {
    return isRepeated(existingReviews, 'nickname', nickname, excludeId);
}

// Validates and cleans the data of a review, including a unique nickname per player.
function validateReview(input, options = {}) {
    const { existingReviews = [], excludeId = null, now = new Date() } = options;
    const body = input || {};

    // Reads the four fields as trimmed text
    const values = {
        nickname: asTrimmedString(body.nickname),
        review_date: asTrimmedString(body.review_date),
        opinion: asTrimmedString(body.opinion),
        rating: asTrimmedString(body.rating)
    };

    // Checks every field and looks for a repeated nickname
    const result = buildResult({
        nickname: checkText(values.nickname, 'El nombre de usuario', REVIEW_LIMITS.NICKNAME_MIN, REVIEW_LIMITS.NICKNAME_MAX)
            ?? (isNicknameTaken(existingReviews, values.nickname, excludeId)
                ? DUPLICATE_NICKNAME_MESSAGE
                : null),
        review_date: checkPastDate(values.review_date, 'La fecha de la reseña', now),
        opinion: checkText(values.opinion, 'La opinión', REVIEW_LIMITS.OPINION_MIN, REVIEW_LIMITS.OPINION_MAX),
        rating: checkInteger(values.rating, 'La puntuación', REVIEW_LIMITS.RATING_MIN, REVIEW_LIMITS.RATING_MAX)
    }, values);

    // Stores the rating as a number
    if (result.valid) {
        values.rating = Number(values.rating);
    }
    return result;
}

// Validates and cleans the data of a player, including a unique name.
function validatePlayer(input, options = {}) {
    const { existingPlayers = [], excludeId = null, now = new Date() } = options;
    const body = input || {};

    // Reads the eight text fields as trimmed text
    const values = {
        player_name: asTrimmedString(body.player_name),
        team: asTrimmedString(body.team),
        league: asTrimmedString(body.league),
        photographer: asTrimmedString(body.photographer),
        position: asTrimmedString(body.position),
        date_of_birth: asTrimmedString(body.date_of_birth),
        price: asTrimmedString(body.price),
        description: asTrimmedString(body.description)
    };

    // Checks every field and looks for a repeated name
    const result = buildResult({
        player_name: checkCapitalizedText(values.player_name, 'El nombre del jugador', PLAYER_LIMITS.NAME_MIN, PLAYER_LIMITS.NAME_MAX)
            ?? (isPlayerNameTaken(existingPlayers, values.player_name, excludeId)
                ? 'Ya existe un jugador con ese nombre.'
                : null),
        team: checkCapitalizedText(values.team, 'El equipo', PLAYER_LIMITS.TEAM_MIN, PLAYER_LIMITS.TEAM_MAX),
        league: checkCapitalizedText(values.league, 'El nombre de la liga', PLAYER_LIMITS.LEAGUE_MIN, PLAYER_LIMITS.LEAGUE_MAX),
        photographer: checkCapitalizedText(values.photographer, 'El fotógrafo', PLAYER_LIMITS.PHOTOGRAPHER_MIN, PLAYER_LIMITS.PHOTOGRAPHER_MAX),
        position: checkPosition(values.position),
        date_of_birth: checkPastDate(values.date_of_birth, 'La fecha de nacimiento', now)
            ?? checkAge(values.date_of_birth, now),
        price: checkInteger(values.price, 'El precio', PLAYER_LIMITS.PRICE_MIN, PLAYER_LIMITS.PRICE_MAX),
        description: checkText(values.description, 'La descripción', PLAYER_LIMITS.DESCRIPTION_MIN, PLAYER_LIMITS.DESCRIPTION_MAX)
    }, values);

    // Fixes the canonical position spelling and stores the price as a number
    if (result.valid) {
        values.position = findPosition(values.position).value;
        values.price = Number(values.price);
    }
    return result;
}

module.exports = {
    DUPLICATE_NICKNAME_MESSAGE,
    PLAYER_LIMITS,
    POSITIONS,
    REVIEW_LIMITS,
    isNicknameTaken,
    isPlayerNameTaken,
    todayISO,
    validatePlayer,
    validateReview
};
