/**
 * public/js/reviewDelete.js – Deletes a review from the player detail page
 * with AJAX (no page reload).
 *
 * The listener is on the review list, so it also works for the reviews added
 * later by /js/reviewCreate.js without reloading the page.
 *
 * Pressing "Borrar":
 *   - sends DELETE /api/player/:id/reviews/:reviewId while the button shows
 *     a spinner,
 *   - success: the review card is removed from the DOM,
 *   - failure: the button is restored and the error modal shows why.
 *
 * Uses fetchJson, setButtonLoading and showErrorModal from /js/ui.js.
 */

(() => {
    const list = document.getElementById('review-list');
    if (!list) return;

    const noReviews = document.getElementById('no-reviews');

    /** Shows the "no reviews" text again when the list has no reviews. */
    function updateEmptyMessage() {
        noReviews.classList.toggle('d-none', list.querySelector('[data-review-card]') !== null);
    }

    // Delegated listener: catches the submit of every review card, also new ones.
    list.addEventListener('submit', async (event) => {
        const form = event.target.closest('[data-review-delete-form]');
        if (!form) return; // it is not a "Borrar" form
        event.preventDefault(); // delete with AJAX, do not reload the page

        const button = form.querySelector('button[type="submit"]');
        setButtonLoading(button, true); // spinner while waiting for the server
        try {
            await fetchJson(form.dataset.deleteUrl, { method: 'DELETE' });
            form.closest('[data-review-card]').remove(); // remove it from the page
            updateEmptyMessage();
        } catch (error) {
            // Server error: restore the button and show the problem in the modal
            setButtonLoading(button, false);
            showErrorModal('No se ha podido borrar la reseña.', [error.message]);
        }
    });
})();
