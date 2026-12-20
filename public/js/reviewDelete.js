// Deletes a review from the detail page with AJAX and removes its card.
(() => {
    const list = document.getElementById('review-list');
    if (!list) return;

    const noReviews = document.getElementById('no-reviews');

    // Shows "no reviews" again when the list is empty.
    function updateEmptyMessage() {
        noReviews.classList.toggle('d-none', list.querySelector('[data-review-card]') !== null);
    }

    // Handles the submit of any review delete form, including new reviews
    list.addEventListener('submit', async (event) => {
        const form = event.target.closest('[data-review-delete-form]');
        if (!form) return; // It is not a delete form
        event.preventDefault(); // Deletes with AJAX, without reloading

        const button = form.querySelector('button[type="submit"]');
        setButtonLoading(button, true); // Spinner while waiting for the server
        try {
            await fetchJson(form.dataset.deleteUrl, { method: 'DELETE' });
            form.closest('[data-review-card]').remove(); // Removes the card from the page
            updateEmptyMessage();
        } catch (error) {
            // Server error: restores the button and shows the problem in the modal
            setButtonLoading(button, false);
            showErrorModal('No se ha podido borrar la reseña.', [error.message]);
        }
    });
})();
