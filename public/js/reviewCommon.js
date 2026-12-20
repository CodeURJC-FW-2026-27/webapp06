// Shared validation and DOM helpers for creating and inline-editing reviews.
const REVIEW_FIELD_NAMES = ['nickname', 'review_date', 'rating', 'opinion'];

// Returns the local error of a review field, or '' if it is valid.
function reviewFieldError(field) {
    const value = field.value.trim(); // Spaces only count as empty
    switch (field.name) {
        case 'nickname':
            if (!value) return 'El nombre de usuario es obligatorio.';
            if (value.length < field.minLength || value.length > field.maxLength) {
                return `El nombre de usuario debe tener entre ${field.minLength} y ${field.maxLength} caracteres.`;
            }
            return '';
        case 'review_date':
            if (!value) return 'La fecha de la reseña es obligatoria.';
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'La fecha de la reseña no es válida.';
            // max holds today's date set by the server, so a future date is rejected
            if (field.max && value > field.max) return 'La fecha de la reseña no puede ser futura.';
            return '';
        case 'rating': {
            if (!value) return 'La puntuación es obligatoria.';
            const rating = Number(value);
            if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
                return 'La puntuación debe ser un número entero entre 1 y 5.';
            }
            return '';
        }
        case 'opinion':
            if (!value) return 'La opinión es obligatoria.';
            if (value.length < field.minLength || value.length > field.maxLength) {
                return `La opinión debe tener entre ${field.minLength} y ${field.maxLength} caracteres.`;
            }
            return '';
    }
    return '';
}

// Shows or clears the error below a review field.
function showReviewFieldError(form, field, message) {
    field.classList.toggle('is-invalid', Boolean(message));
    const feedback = form.querySelector(`[data-error-for="${field.name}"]`);
    if (feedback) feedback.textContent = message;
}

// Shows the per-field errors returned by the server.
function showReviewServerFieldErrors(form, fieldErrors = {}) {
    for (const [name, message] of Object.entries(fieldErrors)) {
        if (form.elements[name]) showReviewFieldError(form, form.elements[name], message);
    }
}

// Validates every review field locally and focuses the first invalid one.
function validateReviewFormLocally(form) {
    let valid = true;
    for (const name of REVIEW_FIELD_NAMES) {
        const field = form.elements[name];
        if (!field) continue;
        const message = reviewFieldError(field);
        showReviewFieldError(form, field, message);
        if (message) valid = false;
    }
    if (!valid) {
        form.querySelector('.is-invalid')?.focus();
    }
    return valid;
}

// Asks the server if the nickname is free, ignoring excludeId when editing.
async function checkReviewNickname(form, checkUrl, excludeId = null) {
    const nicknameField = form.elements.nickname;
    const nickname = nicknameField.value.trim();
    if (reviewFieldError(nicknameField)) return true; // Nothing to ask yet

    try {
        const params = new URLSearchParams({ nickname });
        if (excludeId) params.set('excludeId', excludeId);
        const data = await fetchJson(`${checkUrl}?${params}`);
        if (!form.isConnected) return true; // The inline form closed while waiting
        showReviewFieldError(form, nicknameField, data.available ? '' : data.message);
        return data.available;
    } catch (error) {
        // The server still validates the nickname on submit if this check fails
        if (form.isConnected) {
            showErrorModal('No se ha podido comprobar el nombre de usuario.', [error.message]);
        }
        return true;
    }
}

// Fills or updates a review card with the data returned by the server.
function populateReviewCard(card, review, playerId) {
    card.dataset.reviewId = review.id;
    card.dataset.reviewDate = review.review_date;
    card.querySelector('[data-review-nickname]').textContent = review.nickname;

    const time = card.querySelector('[data-review-date-label]');
    time.dateTime = review.review_date;
    time.textContent = review.date_label;

    const rating = card.querySelector('[data-review-rating]');
    rating.value = String(review.rating);
    rating.setAttribute('value', String(review.rating));
    rating.textContent = review.rating_label;

    card.querySelector('[data-review-opinion]').textContent = review.opinion;

    // Edit and delete URLs for this review
    const reviewUrl = `/player/${playerId}/reviews/${review.id}`;
    const apiUrl = `/api${reviewUrl}`;

    const editControl = card.querySelector('[data-review-edit]');
    if (editControl) {
        editControl.dataset.editUrl = apiUrl;
    }

    const deleteForm = card.querySelector('[data-review-delete-form]');
    if (deleteForm) {
        deleteForm.action = `${reviewUrl}/delete`;
        deleteForm.dataset.deleteUrl = apiUrl;
    }
}

// Inserts a review card in the same order as the server: newest date, then highest id.
function insertReviewCard(list, card) {
    const cards = [...list.querySelectorAll('[data-review-card]')].filter((other) => other !== card);
    const next = cards.find((other) =>
        other.dataset.reviewDate < card.dataset.reviewDate ||
        (other.dataset.reviewDate === card.dataset.reviewDate && other.dataset.reviewId < card.dataset.reviewId)
    );
    list.insertBefore(card, next ?? null);
}
