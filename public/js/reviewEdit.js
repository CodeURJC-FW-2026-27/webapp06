// Inline review editing on the detail page: turns the card into a form and saves with AJAX.
(() => {
    const list = document.getElementById('review-list');
    const editTemplate = document.getElementById('review-edit-template');
    if (!list || !editTemplate) return;

    const playerId = list.dataset.playerId;
    const checkNicknameUrl = list.dataset.checkNicknameUrl;

    // Reads the current review values from the card.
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

    // Gives unique ids to the fields and labels of this inline form.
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

    // Builds the filled inline edit form for a card and wires its events.
    function openInlineEdit(card, editButton) {
        if (card.querySelector('[data-review-edit-form]')) return; // Already open

        const cardBody = card.querySelector('.card-body');
        const article = cardBody.querySelector('article');
        const current = readCardReview(card);
        const editUrl = editButton.dataset.editUrl || `/api/player/${playerId}/reviews/${current.id}`;

        // Copies the form from the template and fills it with the current values
        const form = editTemplate.content.cloneNode(true).querySelector('[data-review-edit-form]');
        assignUniqueFieldIds(form, current.id);

        form.elements.nickname.value = current.nickname;
        form.elements.review_date.value = current.review_date;
        form.elements.rating.value = String(current.rating);
        form.elements.opinion.value = current.opinion;

        const cancelButton = form.querySelector('[data-review-edit-cancel]');
        const saveButton = form.querySelector('[data-review-edit-save]');

        // Removes the form and shows the normal review again.
        function closeInlineEdit() {
            form.remove();
            article.classList.remove('d-none');
            card.querySelector('[data-review-edit]')?.focus();
        }

        // Clears a field error as soon as the user changes the field
        form.addEventListener('input', (event) => {
            if (event.target.name) showReviewFieldError(form, event.target, '');
        });
        form.addEventListener('change', (event) => {
            if (event.target.name) showReviewFieldError(form, event.target, '');
        });

        // Checks the nickname with AJAX on blur, ignoring this review's own id
        form.elements.nickname.addEventListener('blur', (event) => {
            if (event.relatedTarget?.closest('[data-review-edit-cancel]')) return;
            checkReviewNickname(form, checkNicknameUrl, current.id);
        });

        cancelButton.addEventListener('click', closeInlineEdit);

        // Cancels the edit with Escape unless it is saving
        form.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !saveButton.disabled) {
                closeInlineEdit();
            }
        });

        // Validates and sends the edited review
        form.addEventListener('submit', async (event) => {
            event.preventDefault();

            // 1. Local validation with Bootstrap
            if (!validateReviewFormLocally(form)) return;

            // 2. Nickname check and 3. PUT with a spinner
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
                populateReviewCard(card, data.review, playerId); // New data
                closeInlineEdit();                               // Back to the normal view
                insertReviewCard(list, card);                    // Re-sorts by date and id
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

        // Hides the normal review, adds the form and focuses the nickname
        article.classList.add('d-none');
        cardBody.append(form);
        form.elements.nickname.focus();
    }

    // Handles clicks on edit buttons, including dynamically added reviews
    list.addEventListener('click', (event) => {
        const editButton = event.target.closest('[data-review-edit]');
        if (!editButton) return;
        event.preventDefault();
        const card = editButton.closest('[data-review-card]');
        if (card) openInlineEdit(card, editButton);
    });
})();
