// Image zone of the player form: preview, remove, restore, drag & drop and validation.
(() => {
    const dropzone = document.querySelector('[data-image-dropzone]');
    const fileInput = document.getElementById('image');
    const removeImageInput = document.getElementById('remove_image');
    if (!dropzone || !fileInput || !removeImageInput) return;

    // Parts of the image zone
    const emptyBox = dropzone.querySelector('[data-image-empty]');
    const previewBox = dropzone.querySelector('[data-image-preview-box]');
    const previewImg = dropzone.querySelector('[data-image-preview]');
    const filenameEl = dropzone.querySelector('[data-image-filename]');
    const removeButton = dropzone.querySelector('[data-image-remove]');
    const errorBox = document.querySelector('[data-image-error]');
    const removedNotice = document.querySelector('[data-image-removed-notice]');
    const restoreButton = document.querySelector('[data-image-restore]');

    // Allowed types, max size and current image, set by the server in data-* attributes
    const acceptedTypes = new Set(
        (dropzone.dataset.accept || '')
            .split(',')
            .map((type) => type.trim())
            .filter(Boolean)
    );
    const maxBytes = Number(dropzone.dataset.maxBytes) || 5 * 1024 * 1024;
    const maxMb = dropzone.dataset.maxMb || String(maxBytes / (1024 * 1024));
    const initialImage = dropzone.dataset.initialImage || '';
    const initialName = dropzone.dataset.initialName || '';

    let objectUrl = null;
    let dragDepth = 0;

    // Frees the temporary preview URL.
    function revokePreviewUrl() {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
        }
    }

    // Formats a file size in readable units.
    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    // Shows or clears the image error message.
    function setError(message) {
        const hasError = Boolean(message);
        dropzone.classList.toggle('is-invalid', hasError);
        fileInput.classList.toggle('is-invalid', hasError);
        if (errorBox) errorBox.textContent = message;
    }

    // Returns the file validation error, or '' if the file is valid.
    function validateFile(file) {
        if (acceptedTypes.size > 0 && !acceptedTypes.has(file.type)) {
            return 'La imagen debe estar en formato JPG, PNG, WEBP, GIF o AVIF.';
        }
        if (file.size > maxBytes) {
            return `La imagen no puede superar los ${maxMb} MB.`;
        }
        return '';
    }

    // Shows the preview of an image with its label.
    function showPreview(src, label) {
        previewImg.src = src;
        filenameEl.textContent = label;
        emptyBox.classList.add('d-none');
        previewBox.classList.remove('d-none');
    }

    // Leaves the image zone empty.
    function showEmpty() {
        revokePreviewUrl();
        previewImg.removeAttribute('src');
        filenameEl.textContent = '';
        previewBox.classList.add('d-none');
        emptyBox.classList.remove('d-none');
    }

    // Shows the saved or removed state of the current image again.
    function restoreFallbackState() {
        revokePreviewUrl();
        if (initialImage && removeImageInput.value !== 'true') {
            showPreview(initialImage, `Imagen actual: ${initialName}`);
        } else {
            showEmpty();
        }
    }

    // Copies a dropped file into the file input so the form sends it.
    function assignFileToInput(file) {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;
    }

    // Validates a file, copies it to the input when dropped and updates the preview.
    function selectFile(file, syncInput) {
        const error = validateFile(file);
        if (error) {
            setError(error);
            if (!syncInput) {
                fileInput.value = '';
                restoreFallbackState();
            }
            return;
        }

        setError('');
        revokePreviewUrl();
        if (syncInput) {
            assignFileToInput(file);
        }
        objectUrl = URL.createObjectURL(file);
        showPreview(objectUrl, `${file.name} (${formatSize(file.size)})`);
        removeImageInput.value = 'false';
        removedNotice?.classList.add('d-none');
    }

    // Handles the file chosen with the file explorer
    fileInput.addEventListener('change', () => {
        const [file] = fileInput.files;
        if (!file) {
            setError('');
            restoreFallbackState();
            return;
        }
        selectFile(file, false);
    });

    // Opens the file explorer when clicking the zone, except on the remove button
    dropzone.addEventListener('click', (event) => {
        if (event.target.closest('[data-image-remove]')) return;
        fileInput.click();
    });

    // Opens the file explorer with Enter or space on the zone
    dropzone.addEventListener('keydown', (event) => {
        if (event.target !== dropzone) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            fileInput.click();
        }
    });

    // Removes the chosen image and marks the saved one for deletion
    removeButton.addEventListener('click', (event) => {
        event.stopPropagation();
        setError('');
        fileInput.value = '';
        showEmpty();
        if (initialImage) {
            removeImageInput.value = 'true'; // The server deletes the image on save
            removedNotice?.classList.remove('d-none');
        } else {
            removeImageInput.value = 'false';
        }
    });

    // Restores the saved image after it was marked for removal
    restoreButton?.addEventListener('click', () => {
        if (!initialImage) return;
        setError('');
        fileInput.value = '';
        removeImageInput.value = 'false';
        removedNotice?.classList.add('d-none');
        restoreFallbackState();
    });

    // Prevents the browser from opening files dropped outside the zone
    function preventWindowFileDrop(event) {
        if (event.dataTransfer?.types && [...event.dataTransfer.types].includes('Files')) {
            event.preventDefault();
        }
    }
    window.addEventListener('dragover', preventWindowFileDrop);
    window.addEventListener('drop', preventWindowFileDrop);

    // Highlights the zone when a file enters it while dragging
    dropzone.addEventListener('dragenter', (event) => {
        event.preventDefault();
        dragDepth += 1;
        dropzone.classList.add('is-dragover');
    });

    // Keeps the copy effect while dragging over the zone
    dropzone.addEventListener('dragover', (event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        dropzone.classList.add('is-dragover');
    });

    // Removes the highlight when the file leaves the zone
    dropzone.addEventListener('dragleave', (event) => {
        event.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) dropzone.classList.remove('is-dragover');
    });

    // Handles a dropped image
    dropzone.addEventListener('drop', (event) => {
        event.preventDefault();
        dragDepth = 0;
        dropzone.classList.remove('is-dragover');

        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return;
        if (files.length > 1) {
            setError('Solo se puede subir una imagen.');
            return;
        }
        selectFile(files[0], true);
    });

    // Frees the temporary preview URL when leaving the page
    window.addEventListener('beforeunload', revokePreviewUrl);
})();
