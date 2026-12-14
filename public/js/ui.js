/**
 * public/js/ui.js – Interface helpers shared by every page script.
 *
 * Loaded on every page from views/partials/footer.html, after Bootstrap, so
 * all the AJAX features use the same error modal, spinners and fetch wrapper
 * instead of repeating that code:
 *
 *   fetchJson(url, options)         fetch that returns the JSON body and throws
 *                                   an Error with the server message on failure
 *   showErrorModal(message, errors) Bootstrap modal (#errorModal) with the error
 *   setSpinnerVisible(el, visible)  shows or hides a spinner element
 *   setButtonLoading(btn, loading)  disables a button and shows a spinner in it
 *
 * Server error answers follow the agreed format: { error: "message",
 * errors: ["optional", "list"] } with a 4xx/5xx status code.
 */

const NETWORK_ERROR = 'No se ha podido conectar con el servidor. Inténtalo de nuevo.';

/**
 * Sends a request and returns the parsed JSON body.
 * On a network failure or a non-2xx status it throws an Error whose message
 * is the server's "error" field (and whose "errors" property is its list).
 */
async function fetchJson(url, options = {}) {
    let response;
    try {
        response = await fetch(url, {
            ...options,
            headers: { Accept: 'application/json', ...options.headers }
        });
    } catch {
        throw new Error(NETWORK_ERROR);
    }

    // A body that is not JSON (or no body at all) is treated as empty.
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.error || `Error ${response.status} al procesar la petición.`);
        error.errors = Array.isArray(data.errors) ? data.errors : [];
        // Field errors ({ field: message }) so a form can mark its fields
        error.fieldErrors = data.fieldErrors || {};
        error.status = response.status;
        throw error;
    }
    return data;
}

/**
 * Shows the shared error modal with a message and an optional list of
 * errors. If another modal is open (e.g. a confirmation), it is closed first,
 * because Bootstrap does not support two open modals at the same time.
 */
function showErrorModal(message, errors = []) {
    const modalElement = document.getElementById('errorModal');
    modalElement.querySelector('[data-error-message]').textContent = message;

    const list = modalElement.querySelector('[data-error-list]');
    list.replaceChildren(...errors.map((text) => {
        const item = document.createElement('li');
        item.textContent = text; // textContent: server text is never parsed as HTML
        return item;
    }));
    list.classList.toggle('d-none', errors.length === 0);

    const errorModal = bootstrap.Modal.getOrCreateInstance(modalElement);
    const openModal = document.querySelector('.modal.show');
    if (openModal && openModal !== modalElement) {
        openModal.addEventListener('hidden.bs.modal', () => errorModal.show(), { once: true });
        bootstrap.Modal.getInstance(openModal)?.hide();
    } else {
        errorModal.show();
    }
}

/** Shows or hides a spinner (any element hidden with the d-none class). */
function setSpinnerVisible(spinnerElement, visible) {
    spinnerElement.classList.toggle('d-none', !visible);
}

/**
 * Puts a button in the "processing" state: disabled and with a spinner in
 * place of its content. Calling it again with loading = false restores it.
 */
function setButtonLoading(button, loading) {
    if (loading) {
        button.dataset.originalContent = button.innerHTML;
        button.disabled = true;
        button.innerHTML =
            '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>' +
            '<span role="status">Procesando...</span>';
    } else if (button.dataset.originalContent !== undefined) {
        button.innerHTML = button.dataset.originalContent;
        button.disabled = false;
        delete button.dataset.originalContent;
    }
}
