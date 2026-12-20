'use strict';

// Player create/edit form: client validation, AJAX duplicate-name check and AJAX submit.
document.addEventListener('DOMContentLoaded', () => {
    const form = document.querySelector('form.form');
    if (!form) return;

    // References to every field of the form
    const fields = {
        player_name: form.elements.namedItem('player_name'),
        date_of_birth: form.elements.namedItem('date_of_birth'),
        team: form.elements.namedItem('team'),
        position: form.elements.namedItem('position'),
        league: form.elements.namedItem('league'),
        description: form.elements.namedItem('description'),
        image: form.elements.namedItem('image'),
        photographer: form.elements.namedItem('photographer'),
        price: form.elements.namedItem('price')
    };
    const validPositions = ['Portero', 'Defensa', 'Centrocampista', 'Delantero'];
    const imageDropzone = form.querySelector('[data-image-dropzone]');
    // Allowed image types and max size come from the server in data-* attributes
    const acceptedImageTypes = new Set(
        (imageDropzone?.dataset.accept || '').split(',').map((type) => type.trim()).filter(Boolean)
    );
    const imageMaxBytes = Number(imageDropzone?.dataset.maxBytes) || 5 * 1024 * 1024;
    const imageMaxMb = imageDropzone?.dataset.maxMb || String(imageMaxBytes / (1024 * 1024));
    const nameCheckDebounceMs = 300;
    let nameCheckTimer;
    let nameCheckVersion = 0;
    const submitButton = form.querySelector('#submitBtn');

    // Shows the error or valid state of a field with Bootstrap classes.
    function setFieldState(field, error, isValid = false) {
        const feedback = field.closest('.mb-3').querySelector('.invalid-feedback');

        field.classList.toggle('is-invalid', Boolean(error));
        field.classList.toggle('is-valid', !error && isValid);
        feedback.textContent = error || '';
        feedback.classList.toggle('d-block', Boolean(error));
    }

    // Checks a required text: length limits and uppercase first letter.
    function validateTextField(value, label, minLength, maxLength) {
        const normalizedValue = value.trim();
        if (!normalizedValue) {
            return `${label} es obligatorio.`;
        }
        if (normalizedValue.length < minLength || normalizedValue.length > maxLength) {
            return `${label} debe tener entre ${minLength} y ${maxLength} caracteres.`;
        }
        if (!/^\p{Lu}/u.test(normalizedValue)) {
            return `${label} debe empezar por mayúscula.`;
        }
        return null;
    }

    // Returns true if the text is a real date in YYYY-MM-DD format.
    function isValidISODate(value) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!match) return false;

        const [, year, month, day] = match.map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));
        return date.getUTCFullYear() === year &&
            date.getUTCMonth() === month - 1 &&
            date.getUTCDate() === day;
    }

    // Returns today's date as YYYY-MM-DD.
    function getTodayISO() {
        const now = new Date();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${now.getFullYear()}-${month}-${day}`;
    }

    // Calculates age in completed years from a birth date.
    function getAgeInYears(isoDate) {
        const [birthYear, birthMonth, birthDay] = isoDate.split('-').map(Number);
        const today = new Date();
        let age = today.getFullYear() - birthYear;
        const monthDifference = today.getMonth() + 1 - birthMonth;

        if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDay)) {
            age -= 1;
        }
        return age;
    }

    // Checks the birth date: required, real, not future and age between 15 and 55.
    function validateDateOfBirth(field) {
        const value = field.value.trim();
        if (!value) {
            return 'La fecha de nacimiento es obligatoria.';
        }
        if (!isValidISODate(value)) {
            return 'La fecha de nacimiento no es válida.';
        }
        if (value > getTodayISO()) {
            return 'La fecha de nacimiento no puede ser futura.';
        }

        const age = getAgeInYears(value);
        if (age < 15) {
            return 'El jugador debe tener al menos 15 años.';
        }
        if (age > 55) {
            return 'El jugador no puede tener más de 55 años.';
        }
        return null;
    }

    // Checks the price: a required integer within the input's min and max.
    function validatePrice(field) {
        const value = field.value.trim();
        if (!value) {
            return 'El precio es obligatorio.';
        }

        const price = Number(value);
        const min = Number(field.min);
        const max = Number(field.max);
        if (!/^-?\d+$/.test(value) || !Number.isFinite(price) || price < min || price > max) {
            return `El precio debe ser un número entero entre ${min} y ${max}.`;
        }
        return null;
    }

    // Checks the selected image type and size.
    function validateImage(field) {
        const file = field.files[0];
        if (!file) {
            // No file: keep any error already shown in the image zone
            const existingError = field.closest('.mb-3').querySelector('[data-image-error]')?.textContent.trim();
            return field.classList.contains('is-invalid') ? existingError || null : null;
        }
        if (acceptedImageTypes.size > 0 && !acceptedImageTypes.has(file.type)) {
            return 'La imagen debe estar en formato JPG, PNG, WEBP, GIF o AVIF.';
        }
        if (file.size > imageMaxBytes) {
            return `La imagen no puede superar los ${imageMaxMb} MB.`;
        }
        return null;
    }

    // Runs the right validation for the field and returns its error or null.
    function validateField(field) {
        switch (field.name) {
            case 'player_name':
                return validateTextField(field.value, 'El nombre del jugador', field.minLength, field.maxLength);
            case 'team':
                return validateTextField(field.value, 'El equipo', field.minLength, field.maxLength);
            case 'league':
                return validateTextField(field.value, 'El nombre de la liga', field.minLength, field.maxLength);
            case 'photographer':
                return validateTextField(field.value, 'El fotógrafo', field.minLength, field.maxLength);
            case 'position':
                if (!field.value) return 'La posición es obligatoria.';
                return validPositions.some((position) => position.toLowerCase() === field.value.toLowerCase())
                    ? null
                    : `La posición debe ser una de: ${validPositions.join(', ')}.`;
            case 'date_of_birth':
                return validateDateOfBirth(field);
            case 'description': {
                const description = field.value.trim();
                if (!description) return 'La descripción es obligatoria.';
                if (description.length < field.minLength || description.length > field.maxLength) {
                    return `La descripción debe tener entre ${field.minLength} y ${field.maxLength} caracteres.`;
                }
                return null;
            }
            case 'image':
                return validateImage(field);
            case 'price':
                return validatePrice(field);
            default:
                return null;
        }
    }

    // Validates the player name locally, without asking the server.
    function validatePlayerNameLocally() {
        return validateField(fields.player_name);
    }

    // Validates the name locally and asks the server if it already exists.
    async function validatePlayerName() {
        const nameField = fields.player_name;
        const localError = validatePlayerNameLocally();
        if (localError) {
            setFieldState(nameField, localError);
            return false;
        }

        const name = nameField.value.trim();
        const version = ++nameCheckVersion; // Used to ignore outdated responses
        setFieldState(nameField, null);

        // AJAX request: /api/player/check-name (with excludeId when editing)
        const parameters = new URLSearchParams({ name });
        if (form.dataset.excludeId) {
            parameters.set('excludeId', form.dataset.excludeId);
        }

        try {
            const data = await fetchJson(`/api/player/check-name?${parameters.toString()}`);

            // Ignores the answer if the name changed while waiting
            if (version !== nameCheckVersion || name !== nameField.value.trim()) {
                return false;
            }
            if (typeof data.exists !== 'boolean') {
                setFieldState(nameField, 'No se pudo comprobar el nombre del jugador.');
                return false;
            }
            if (data.exists) {
                setFieldState(nameField, 'Ya existe un jugador con ese nombre.');
                return false;
            }

            setFieldState(nameField, null, true);
            return true;
        } catch (error) {
            if (version === nameCheckVersion) {
                setFieldState(nameField, error.message || 'No se pudo comprobar el nombre del jugador.');
            }
            return false;
        }
    }

    // Waits until the user stops typing before checking the name.
    function scheduleNameValidation() {
        clearTimeout(nameCheckTimer);
        nameCheckVersion += 1;

        const localError = validatePlayerNameLocally();
        if (localError) {
            setFieldState(fields.player_name, localError);
            return;
        }

        setFieldState(fields.player_name, null);
        nameCheckTimer = setTimeout(() => {
            validatePlayerName();
        }, nameCheckDebounceMs);
    }

    // Validates the whole form and returns whether it is valid and the first invalid field.
    async function validateForm() {
        clearTimeout(nameCheckTimer);
        let firstInvalidField = null;

        if (!await validatePlayerName()) {
            firstInvalidField = fields.player_name;
        }

        Object.values(fields)
            .filter((field) => field !== fields.player_name)
            .forEach((field) => {
                const error = validateField(field);
                setFieldState(field, error, !error);
                if (error && !firstInvalidField) {
                    firstInvalidField = field;
                }
            });

        return {
            valid: firstInvalidField === null,
            firstInvalidField
        };
    }

    // Checks the name while typing and when leaving the field
    fields.player_name.addEventListener('input', scheduleNameValidation);
    fields.player_name.addEventListener('blur', scheduleNameValidation);

    // Validates the other fields on input, change and blur
    Object.values(fields)
        .filter((field) => field !== fields.player_name)
        .forEach((field) => {
            const validateOnChange = () => {
                const error = validateField(field);
                setFieldState(field, error, !error);
            };
            field.addEventListener('input', validateOnChange);
            field.addEventListener('change', validateOnChange);
            field.addEventListener('blur', validateOnChange);
        });

    // Submits the form with AJAX
    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        // 1. Validates everything in the browser and focuses the first invalid field
        const validation = await validateForm();
        if (!validation.valid) {
            validation.firstInvalidField.focus();
            return;
        }

        // 2. Sends FormData with a spinner on the button
        setButtonLoading(submitButton, true);
        try {
            const formData = new FormData(event.target);
            const data = await fetchJson(form.action, {
                method: 'POST',
                body: formData
            });
            if (!data.success || !data.id) {
                showErrorModal('El servidor no devolvió los datos del jugador guardado.');
                return;
            }

            // 3. Goes to the saved player's detail page
            window.location.assign(`/player/${encodeURIComponent(data.id)}`);
        } catch (error) {
            console.error('Could not submit the player form:', error);
            showErrorModal(
                error.message || 'No se pudo guardar el jugador. Inténtalo de nuevo.',
                Array.isArray(error.errors) ? error.errors : []
            );
        } finally {
            setButtonLoading(submitButton, false);
        }
    });
});
