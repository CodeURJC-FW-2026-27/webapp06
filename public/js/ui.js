// Shared interface helpers: JSON fetch, error modal, spinners and loading buttons.
const NETWORK_ERROR = 'No se ha podido conectar con el servidor. Inténtalo de nuevo.';

// Fetches a URL and returns its JSON body, throwing an Error with the server message on failure.
async function fetchJson(url, options = {}) {
    let response;
    try {
        response = await fetch(url, {
            ...options,
            headers: { Accept: 'application/json', ...options.headers }
        });
    } catch {
        // Same fields as a server error, so every caller can read them
        throw Object.assign(new Error(NETWORK_ERROR), { errors: [], fieldErrors: {} });
    }

    // Treats a missing or non-JSON body as empty
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.error || `Error ${response.status} al procesar la petición.`);
        error.errors = Array.isArray(data.errors) ? data.errors : [];
        // Per-field errors ({ field: message }) so a form can mark its fields
        error.fieldErrors = data.fieldErrors || {};
        error.status = response.status;
        throw error;
    }
    return data;
}

// Opens the shared error modal, closing any other open modal first.
function showErrorModal(message, errors = []) {
    const modalElement = document.getElementById('errorModal');
    modalElement.querySelector('[data-error-message]').textContent = message;

    const list = modalElement.querySelector('[data-error-list]');
    list.replaceChildren(...errors.map((text) => {
        const item = document.createElement('li');
        item.textContent = text; // Uses textContent so server text is never parsed as HTML
        return item;
    }));
    list.classList.toggle('d-none', errors.length === 0);

    const errorModal = bootstrap.Modal.getOrCreateInstance(modalElement);
    const openModal = document.querySelector('.modal.show');
    if (openModal && openModal !== modalElement) {
        // Waits for the other modal to close and then opens the error one
        openModal.addEventListener('hidden.bs.modal', () => errorModal.show(), { once: true });
        bootstrap.Modal.getInstance(openModal)?.hide();
    } else {
        errorModal.show();
    }
}

// Shows or hides a spinner element using the d-none class.
function setSpinnerVisible(spinnerElement, visible) {
    spinnerElement.classList.toggle('d-none', !visible);
}

// Disables a button and shows a spinner in it, or restores it when loading is false.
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
