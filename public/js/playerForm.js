'use strict';

document.addEventListener('DOMContentLoaded', () => {
    const form = document.querySelector('form.form');
    if (!form) return;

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
    const acceptedImageTypes = new Set(
        (imageDropzone?.dataset.accept || '').split(',').map((type) => type.trim()).filter(Boolean)
    );
    const imageMaxBytes = Number(imageDropzone?.dataset.maxBytes) || 5 * 1024 * 1024;
    const imageMaxMb = imageDropzone?.dataset.maxMb || String(imageMaxBytes / (1024 * 1024));
    const nameCheckDebounceMs = 300;
    let nameCheckTimer;
    let nameCheckVersion = 0;
    const submitButton = form.querySelector('#submitBtn');

    function setFieldState(field, error, isValid = false) {
        const feedback = field.closest('.mb-3').querySelector('.invalid-feedback');

        field.classList.toggle('is-invalid', Boolean(error));
        field.classList.toggle('is-valid', !error && isValid);
        feedback.textContent = error || '';
        feedback.classList.toggle('d-block', Boolean(error));
    }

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

    function isValidISODate(value) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!match) return false;

        const [, year, month, day] = match.map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));
        return date.getUTCFullYear() === year &&
            date.getUTCMonth() === month - 1 &&
            date.getUTCDate() === day;
    }

    function getTodayISO() {
        const now = new Date();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${now.getFullYear()}-${month}-${day}`;
    }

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

    function validateImage(field) {
        const file = field.files[0];
        if (!file) {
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

    function validatePlayerNameLocally() {
        return validateField(fields.player_name);
    }

    async function validatePlayerName() {
        const nameField = fields.player_name;
        const localError = validatePlayerNameLocally();
        if (localError) {
            setFieldState(nameField, localError);
            return false;
        }

        const name = nameField.value.trim();
        const version = ++nameCheckVersion;
        setFieldState(nameField, null);

        const parameters = new URLSearchParams({ name });
        if (form.dataset.excludeId) {
            parameters.set('excludeId', form.dataset.excludeId);
        }

        try {
            const data = await fetchJson(`/api/player/check-name?${parameters.toString()}`);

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

    fields.player_name.addEventListener('input', scheduleNameValidation);
    fields.player_name.addEventListener('blur', scheduleNameValidation);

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

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const validation = await validateForm();
        if (!validation.valid) {
            validation.firstInvalidField.focus();
            return;
        }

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
