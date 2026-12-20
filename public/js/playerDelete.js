// Deletes the player from the detail page with AJAX after modal confirmation.
(() => {
    const confirmButton = document.getElementById('confirm-delete-player');
    if (!confirmButton) return;

    // Sends the DELETE request with a spinner, then goes home or shows the error.
    confirmButton.addEventListener('click', async () => {
        // Disables the button with a spinner while the server deletes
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
