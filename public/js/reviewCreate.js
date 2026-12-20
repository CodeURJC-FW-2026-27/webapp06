// Creates a review on the detail page with AJAX and adds its card without reloading.
(() => {
    const form = document.getElementById('review-create-form');
    if (!form) return;

    const list = document.getElementById('review-list');
    const noReviews = document.getElementById('no-reviews');
    const template = document.getElementById('review-card-template');
    const submitButton = document.getElementById('add-review-btn');
    const fields = REVIEW_FIELD_NAMES.map((name) => form.elements[name]);

    // Builds the new review card from the template and adds it to the list.
    function addReview(review) {
        const card = template.content.cloneNode(true).querySelector('[data-review-card]');
        populateReviewCard(card, review, list.dataset.playerId);
        insertReviewCard(list, card);
        noReviews.classList.add('d-none'); // There is at least one review now
    }

    // Clears the form fields and their errors.
    function clearForm() {
        form.reset();
        for (const field of fields) showReviewFieldError(form, field, '');
    }

    // Removes a field error as soon as the user types in it
    form.addEventListener('input', (event) => {
        if (event.target.name) showReviewFieldError(form, event.target, '');
    });

    // Checks the nickname with AJAX when leaving the field
    form.elements.nickname.addEventListener('blur', () => {
        checkReviewNickname(form, form.dataset.checkNicknameUrl);
    });

    // Validates and sends the review when submitting the form
    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        // 1. Local validation: errors below each field with Bootstrap
        if (!validateReviewFormLocally(form)) return;

        // 2. Server nickname check and 3. sending, with a spinner on the button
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
            addReview(data.review); // Adds the review to the list
            clearForm();            // Clears the fields
        } catch (error) {
            // Server error: closable dialog to fix the data and send again
            showErrorModal('No se ha podido crear la reseña.', [error.message, ...error.errors]);
            showReviewServerFieldErrors(form, error.fieldErrors);
        } finally {
            setButtonLoading(submitButton, false);
        }
    });
})();
