/**
 * public/js/reviewCreate.js – Creates a review of the player from the detail
 * page with AJAX (no page reload).
 *
 *   1. Local validation: HTML limits and the rules HTML cannot check (spaces
 *      only, future date...). The error goes below each field with Bootstrap.
 *   2. Server validation: the nickname must not be used by another review of
 *      this player. It is checked with an AJAX request when the field loses
 *      the focus and again before sending the form.
 *   3. Sending: POST /api/player/:id/reviews with AJAX and a spinner in the
 *      button. On error a closable Bootstrap modal shows the problem. On
 *      success the form is cleared and the new review is added to the list.
 *
 * Uses fetchJson, setButtonLoading and showErrorModal from /js/ui.js.
 */

(() => {
    const form = document.getElementById('review-create-form');
    if (!form) return;

    const list = document.getElementById('review-list');
    const noReviews = document.getElementById('no-reviews');
    const template = document.getElementById('review-card-template');
    const submitButton = document.getElementById('add-review-btn');
    const fields = ['nickname', 'review_date', 'rating', 'opinion'].map((name) => form.elements[name]);

    // --- Validation helpers ------------------------------------------------

    /** Error message of a field checked in the browser, or '' if it is valid. */
    function localError(field) {
        const value = field.value.trim(); // spaces only count as empty
        switch (field.name) {
            case 'nickname':
                if (!value) return 'El nombre de usuario es obligatorio.';
                if (value.length < field.minLength || value.length > field.maxLength) {
                    return `El nombre de usuario debe tener entre ${field.minLength} y ${field.maxLength} caracteres.`;
                }
                return '';
            case 'review_date':
                if (!value) return 'La fecha de la reseña es obligatoria.';
                // max holds today's date (set by the server), so a future date is rejected
                if (value > field.max) return 'La fecha de la reseña no puede ser futura.';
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

    /** Shows the error below the field (Bootstrap .is-invalid) or clears it. */
    function showFieldError(field, message) {
        field.classList.toggle('is-invalid', Boolean(message));
        const feedback = form.querySelector(`[data-error-for="${field.name}"]`);
        if (feedback) feedback.textContent = message;
    }

    /** Shows the field errors sent by the server (validation.fieldErrors). */
    function showServerFieldErrors(fieldErrors = {}) {
        for (const [name, message] of Object.entries(fieldErrors)) {
            if (form.elements[name]) showFieldError(form.elements[name], message);
        }
    }

    // --- AJAX validation of a duplicated nickname --------------------------

    /** Asks the server if the nickname is free. Returns true when available. */
    async function checkNickname() {
        const nickname = form.elements.nickname.value.trim();
        if (localError(form.elements.nickname)) return true; // nothing to ask yet

        try {
            const url = `${form.dataset.checkNicknameUrl}?nickname=${encodeURIComponent(nickname)}`;
            const data = await fetchJson(url);
            showFieldError(form.elements.nickname, data.available ? '' : data.message);
            return data.available;
        } catch (error) {
            // If the check fails, the server still validates the nickname on submit.
            showErrorModal('No se ha podido comprobar el nombre de usuario.', [error.message]);
            return true;
        }
    }

    // --- Adding the new review to the list without reloading ---------------

    /** Inserts the card in order: newest date first, then highest id (as on the server). */
    function insertReviewCard(card) {
        const cards = [...list.querySelectorAll('[data-review-card]')];
        const next = cards.find((other) =>
            other.dataset.reviewDate < card.dataset.reviewDate ||
            (other.dataset.reviewDate === card.dataset.reviewDate && other.dataset.reviewId < card.dataset.reviewId)
        );
        list.insertBefore(card, next ?? null);
    }

    /** Builds the card of the new review from the <template> and shows it in the list. */
    function addReview(review) {
        const card = template.content.cloneNode(true).querySelector('[data-review-card]');
        const playerId = list.dataset.playerId;

        card.dataset.reviewId = review.id;
        card.dataset.reviewDate = review.review_date;
        card.querySelector('[data-review-nickname]').textContent = review.nickname;
        const time = card.querySelector('[data-review-date-label]');
        time.dateTime = review.review_date;
        time.textContent = review.date_label;
        const rating = card.querySelector('[data-review-rating]');
        rating.value = review.rating;
        rating.textContent = review.rating_label;
        card.querySelector('[data-review-opinion]').textContent = review.opinion;
        // URLs of the new review (edit page, delete without JavaScript and AJAX delete)
        const reviewUrl = `/player/${playerId}/reviews/${review.id}`;
        card.querySelector('[data-review-edit]').href = `${reviewUrl}/edit`;
        const deleteForm = card.querySelector('[data-review-delete-form]');
        deleteForm.action = `${reviewUrl}/delete`;
        deleteForm.dataset.deleteUrl = `/api${reviewUrl}`;

        insertReviewCard(card);
        noReviews.classList.add('d-none'); // there is at least one review now
    }

    /** Clears the form fields and any validation error left on them. */
    function clearForm() {
        form.reset();
        for (const field of fields) showFieldError(field, '');
    }

    // --- Events -----------------------------------------------------------

    // Typing in a field removes its error (it will be checked again on submit).
    form.addEventListener('input', (event) => {
        if (event.target.name) showFieldError(event.target, '');
    });

    // Leaving the nickname field checks the duplicated nickname with AJAX.
    form.elements.nickname.addEventListener('blur', checkNickname);

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        // 1. Local validation: errors below each field with Bootstrap
        let valid = true;
        for (const field of fields) {
            const message = localError(field);
            showFieldError(field, message);
            if (message) valid = false;
        }
        if (!valid) {
            form.querySelector('.is-invalid')?.focus();
            return;
        }

        // 2. Server validation (duplicated nickname) and 3. sending the form.
        // The spinner is shown in the button while waiting for the server.
        setButtonLoading(submitButton, true);
        try {
            if (!(await checkNickname())) {
                form.elements.nickname.focus();
                return;
            }
            const data = await fetchJson(form.dataset.apiUrl, {
                method: 'POST',
                body: new URLSearchParams(new FormData(form))
            });
            addReview(data.review);
            clearForm();
        } catch (error) {
            // Server error: closable dialog, so the user can fix the data and send again
            showErrorModal('No se ha podido crear la reseña.', [error.message, ...error.errors]);
            showServerFieldErrors(error.fieldErrors);
        } finally {
            setButtonLoading(submitButton, false);
        }
    });
})();
