/**
 * public/js/playerImage.js – Advanced image handling in the player create and
 * edit forms (views/playerForm.html):
 *
 *   - Instant preview of the selected or dropped image (and current image when editing).
 *   - "Quitar imagen" button to clear the selection; when editing a player that
 *     had a saved image, sets the hidden remove_image field to "true" so the
 *     server physically deletes the file from uploads/ on save.
 *   - Drag & drop zone from the OS file explorer, synced with the real
 *     <input type="file"> via DataTransfer so both standard POST and FormData
 *     submissions receive the dropped file automatically.
 *   - Client-side validation of image MIME type and maximum file size matching
 *     the server limits in utils/images.js.
 */

(() => {
    const dropzone = document.querySelector('[data-image-dropzone]');
    const fileInput = document.getElementById('image');
    const removeImageInput = document.getElementById('remove_image');
    if (!dropzone || !fileInput || !removeImageInput) return;

    const emptyBox = dropzone.querySelector('[data-image-empty]');
    const previewBox = dropzone.querySelector('[data-image-preview-box]');
    const previewImg = dropzone.querySelector('[data-image-preview]');
    const filenameEl = dropzone.querySelector('[data-image-filename]');
    const removeButton = dropzone.querySelector('[data-image-remove]');
    const errorBox = document.querySelector('[data-image-error]');
    const removedNotice = document.querySelector('[data-image-removed-notice]');
    const restoreButton = document.querySelector('[data-image-restore]');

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

    function revokePreviewUrl() {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
        }
    }

    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    function setError(message) {
        const hasError = Boolean(message);
        dropzone.classList.toggle('is-invalid', hasError);
        fileInput.classList.toggle('is-invalid', hasError);
        if (errorBox) errorBox.textContent = message;
    }

    function validateFile(file) {
        if (acceptedTypes.size > 0 && !acceptedTypes.has(file.type)) {
            return 'La imagen debe estar en formato JPG, PNG, WEBP, GIF o AVIF.';
        }
        if (file.size > maxBytes) {
            return `La imagen no puede superar los ${maxMb} MB.`;
        }
        return '';
    }

    function showPreview(src, label) {
        previewImg.src = src;
        filenameEl.textContent = label;
        emptyBox.classList.add('d-none');
        previewBox.classList.remove('d-none');
    }

    function showEmpty() {
        revokePreviewUrl();
        previewImg.removeAttribute('src');
        filenameEl.textContent = '';
        previewBox.classList.add('d-none');
        emptyBox.classList.remove('d-none');
    }

    /** Restores the visual preview to match what is currently saved/cleared. */
    function restoreFallbackState() {
        revokePreviewUrl();
        if (initialImage && removeImageInput.value !== 'true') {
            showPreview(initialImage, `Imagen actual: ${initialName}`);
        } else {
            showEmpty();
        }
    }

    /** Copies a dropped File into the native file input so form submission sends it. */
    function assignFileToInput(file) {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;
    }

    /** Validates `file`, syncs the file input when dropped, and updates the preview. */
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

    // --- File picker events -----------------------------------------------

    fileInput.addEventListener('change', () => {
        const [file] = fileInput.files;
        if (!file) {
            setError('');
            restoreFallbackState();
            return;
        }
        selectFile(file, false);
    });

    dropzone.addEventListener('click', (event) => {
        if (event.target.closest('[data-image-remove]')) return;
        fileInput.click();
    });

    dropzone.addEventListener('keydown', (event) => {
        if (event.target !== dropzone) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            fileInput.click();
        }
    });

    // --- Remove / restore current image -----------------------------------

    removeButton.addEventListener('click', (event) => {
        event.stopPropagation();
        setError('');
        fileInput.value = '';
        showEmpty();
        if (initialImage) {
            removeImageInput.value = 'true';
            removedNotice?.classList.remove('d-none');
        } else {
            removeImageInput.value = 'false';
        }
    });

    restoreButton?.addEventListener('click', () => {
        if (!initialImage) return;
        setError('');
        fileInput.value = '';
        removeImageInput.value = 'false';
        removedNotice?.classList.add('d-none');
        restoreFallbackState();
    });

    // --- Drag & drop from the file explorer -------------------------------

    function preventWindowFileDrop(event) {
        if (event.dataTransfer?.types && [...event.dataTransfer.types].includes('Files')) {
            event.preventDefault();
        }
    }
    window.addEventListener('dragover', preventWindowFileDrop);
    window.addEventListener('drop', preventWindowFileDrop);

    dropzone.addEventListener('dragenter', (event) => {
        event.preventDefault();
        dragDepth += 1;
        dropzone.classList.add('is-dragover');
    });

    dropzone.addEventListener('dragover', (event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        dropzone.classList.add('is-dragover');
    });

    dropzone.addEventListener('dragleave', (event) => {
        event.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) dropzone.classList.remove('is-dragover');
    });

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

    window.addEventListener('beforeunload', revokePreviewUrl);
})();
