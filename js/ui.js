'use strict';

/**
 * Displays one or more error messages in the shared Bootstrap modal.
 * @param {string|string[]} errors Error message or list of error messages.
 */
function showErrorModal(errors) {
    const body = document.getElementById('errorModalBody');
    const modalElement = document.getElementById('errorModal');
    const messages = Array.isArray(errors) ? errors : [errors];

    body.replaceChildren();
    messages.forEach((message) => {
        const paragraph = document.createElement('p');
        paragraph.className = 'mb-2';
        paragraph.textContent = String(message);
        body.appendChild(paragraph);
    });

    new bootstrap.Modal(modalElement).show();
}

/**
 * Toggles a request spinner and disables its associated submit button.
 * @param {string} spinnerId Spinner element ID.
 * @param {string} buttonId Button element ID.
 * @param {boolean} isLoading Whether the request is in progress.
 */
function toggleSpinner(spinnerId, buttonId, isLoading) {
    const spinner = document.getElementById(spinnerId);
    const button = document.getElementById(buttonId);

    spinner.classList.toggle('d-none', !isLoading);
    button.disabled = isLoading;
}

window.showErrorModal = showErrorModal;
window.toggleSpinner = toggleSpinner;
