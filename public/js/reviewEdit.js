/**
 * public/js/reviewEdit.js – Inline editing of a review on the player detail
 * page with AJAX (no separate edit page and no page reload).
 *
 * The click listener is delegated on #review-list, so it works both for
 * server-rendered reviews and for reviews added dynamically by reviewCreate.js.
 *
 * Pressing "Editar":
 *   - replaces the review card body in-place with a pre-filled form cloned
 *     from #review-edit-template (reusing the same fields and Bootstrap/JS/AJAX
 *     validations as creating a review, excluding the edited review's own id
 *     from duplicate-nickname checks),
 *   - submitting sends PUT /api/player/:id/reviews/:reviewId while showing a
 *     spinner in the save button,
 *   - on error: shows the closable Bootstrap error modal and highlights any
 *     server field errors while keeping the form open to retry,
 *   - on success: restores the card to normal view with the updated data and
 *     keeps the list sorted by date/id as on the server,
 *   - pressing "Cancelar" (or Escape) restores the original view untouched.
 *
 * Uses fetchJson, setButtonLoading and showErrorModal from /js/ui.js, and the
 * shared helpers from /js/reviewCommon.js.
 */

(() => {
    const list = document.getElementById('review-list');
    const editTemplate = document.getElementById('review-edit-template');
    if (!list || !editTemplate) return;

    const playerId = list.dataset.playerId;
    const checkNicknameUrl = list.dataset.checkNicknameUrl;

    /** Reads the review's current values from the card DOM. */
    function readCardReview(card) {
        const ratingEl = card.querySelector('[data-review-rating]');
        return {
            id: card.dataset.reviewId,
            nickname: card.querySelector('[data-review-nickname]').textContent,
            review_date: card.dataset.reviewDate,
            rating: ratingEl.getAttribute('value') ?? ratingEl.value ?? '',
            opinion: card.querySelector('[data-review-opinion]').textContent
        };
    }

    /** Gives every field and its <label> a unique id for this review's inline form. */
    function assignUniqueFieldIds(form, reviewId) {
        for (const name of REVIEW_FIELD_NAMES) {
            const field = form.elements[name];
            if (!field) continue;
            const newId = `edit-review-${reviewId}-${name}`;
            const label = form.querySelector(`label[for="${field.id}"]`);
            field.id = newId;
            if (label) label.htmlFor = newId;
        }
    }

    /** Builds the pre-filled inline edit form for `card` and wires its events. */
    function openInlineEdit(card, editButton) {
        if (card.querySelector('[data-review-edit-form]')) return;

        const cardBody = card.querySelector('.card-body');
        const article = cardBody.querySelector('article');
        const current = readCardReview(card);
        const editUrl = editButton.dataset.editUrl || `/api/player/${playerId}/reviews/${current.id}`;

        const form = editTemplate.content.cloneNode(true).querySelector('[data-review-edit-form]');
        assignUniqueFieldIds(form, current.id);

        form.elements.nickname.value = current.nickname;
        form.elements.review_date.value = current.review_date;
        form.elements.rating.value = String(current.rating);
        form.elements.opinion.value = current.opinion;

        const cancelButton = form.querySelector('[data-review-edit-cancel]');
        const saveButton = form.querySelector('[data-review-edit-save]');

        function closeInlineEdit() {
            form.remove();
            article.classList.remove('d-none');
            card.querySelector('[data-review-edit]')?.focus();
        }

        // Clear Bootstrap error as soon as the user modifies a field.
        form.addEventListener('input', (event) => {
            if (event.target.name) showReviewFieldError(form, event.target, '');
        });
        form.addEventListener('change', (event) => {
            if (event.target.name) showReviewFieldError(form, event.target, '');
        });

        // AJAX duplicate-nickname check on blur (excluding this review's own id).
        form.elements.nickname.addEventListener('blur', (event) => {
            if (event.relatedTarget?.closest('[data-review-edit-cancel]')) return;
            checkReviewNickname(form, checkNicknameUrl, current.id);
        });

        cancelButton.addEventListener('click', closeInlineEdit);

        form.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !saveButton.disabled) {
                closeInlineEdit();
            }
        });

        form.addEventListener('submit', async (event) => {
            event.preventDefault();

            // 1. Local Bootstrap/JS validation
            if (!validateReviewFormLocally(form)) return;

            // 2. Server duplicate-nickname check and 3. PUT update with spinner
            cancelButton.disabled = true;
            setButtonLoading(saveButton, true);
            try {
                if (!(await checkReviewNickname(form, checkNicknameUrl, current.id))) {
                    form.elements.nickname.focus();
                    return;
                }
                const data = await fetchJson(editUrl, {
                    method: 'PUT',
                    body: new URLSearchParams(new FormData(form))
                });
                populateReviewCard(card, data.review, playerId);
                closeInlineEdit();
                insertReviewCard(list, card);
            } catch (error) {
                const details = error.errors.length ? error.errors : [error.message];
                showErrorModal('No se ha podido actualizar la reseña.', details);
                showReviewServerFieldErrors(form, error.fieldErrors);
            } finally {
                if (form.isConnected) {
                    setButtonLoading(saveButton, false);
                    cancelButton.disabled = false;
                }
            }
        });

        article.classList.add('d-none');
        cardBody.append(form);
        form.elements.nickname.focus();
    }

    // Delegated listener: works for both initial and dynamically added reviews.
    list.addEventListener('click', (event) => {
        const editButton = event.target.closest('[data-review-edit]');
        if (!editButton) return;
        event.preventDefault();
        const card = editButton.closest('[data-review-card]');
        if (card) openInlineEdit(card, editButton);
    });
})();
