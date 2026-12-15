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
 * Uses fetchJson, setButtonLoading and showErrorModal from /js/ui.js, and the
 * shared review helpers from /js/reviewCommon.js.
 */

(() => {
    const form = document.getElementById('review-create-form');
    if (!form) return;

    const list = document.getElementById('review-list');
    const noReviews = document.getElementById('no-reviews');
    const template = document.getElementById('review-card-template');
    const submitButton = document.getElementById('add-review-btn');
    const fields = REVIEW_FIELD_NAMES.map((name) => form.elements[name]);

    /** Builds the card of the new review from the <template> and shows it in the list. */
    function addReview(review) {
        const card = template.content.cloneNode(true).querySelector('[data-review-card]');
        populateReviewCard(card, review, list.dataset.playerId);
        insertReviewCard(list, card);
        noReviews.classList.add('d-none'); // there is at least one review now
    }

    /** Clears the form fields and any validation error left on them. */
    function clearForm() {
        form.reset();
        for (const field of fields) showReviewFieldError(form, field, '');
    }

    // --- Events -----------------------------------------------------------

    // Typing in a field removes its error (it will be checked again on submit).
    form.addEventListener('input', (event) => {
        if (event.target.name) showReviewFieldError(form, event.target, '');
    });

    // Leaving the nickname field checks the duplicated nickname with AJAX.
    form.elements.nickname.addEventListener('blur', () => {
        checkReviewNickname(form, form.dataset.checkNicknameUrl);
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        // 1. Local validation: errors below each field with Bootstrap
        if (!validateReviewFormLocally(form)) return;

        // 2. Server validation (duplicated nickname) and 3. sending the form.
        // The spinner is shown in the button while waiting for the server.
        setButtonLoading(submitButton, true);
        try {
            if (!(await checkReviewNickname(form, form.dataset.checkNicknameUrl))) {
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
            showReviewServerFieldErrors(form, error.fieldErrors);
        } finally {
            setButtonLoading(submitButton, false);
        }
    });
})();
