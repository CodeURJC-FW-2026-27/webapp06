/**
 * public/js/playerDelete.js – Deletes the player of the detail page with AJAX.
 *
 * The "Borrar" button opens a Bootstrap confirmation modal. Confirming sends
 * DELETE /api/player/:id while the button shows a spinner:
 *   - success: go to the home page (the URL the server returns),
 *   - failure: the confirmation modal closes and the error modal shows why.
 *
 * Uses fetchJson, setButtonLoading and showErrorModal from /js/ui.js.
 */

(() => {
    const confirmButton = document.getElementById('confirm-delete-player');
    if (!confirmButton) return;

    confirmButton.addEventListener('click', async () => {
        setButtonLoading(confirmButton, true);
        try {
            const data = await fetchJson(confirmButton.dataset.deleteUrl, { method: 'DELETE' });
            window.location.assign(data.redirectUrl || '/');
        } catch (error) {
            setButtonLoading(confirmButton, false);
            showErrorModal('No se ha podido borrar el jugador.', [error.message]);
        }
    });
})();
