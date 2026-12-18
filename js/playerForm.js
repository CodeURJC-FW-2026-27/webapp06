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
    const validPositions = ['portero', 'defensa', 'centrocampista', 'delantero'];
    const imageMaxBytes = 5 * 1024 * 1024;
    const nameCheckDebounceMs = 300;
    let nameCheckTimer;
    let nameCheckVersion = 0;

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
        if (!/^[A-ZÁÉÍÓÚÑ]/.test(normalizedValue)) {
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
        if (!Number.isFinite(price) || !Number.isInteger(price)) {
            return 'El precio debe ser un número entero.';
        }
        if (price < 0 || price > 999999999) {
            return 'El precio debe estar entre 0 y 999999999.';
        }
        return null;
    }

    function validateImage(field) {
        const file = field.files[0];
        if (!file) {
            return field.required ? 'La imagen es obligatoria.' : null;
        }
        if (!file.type || !file.type.startsWith('image/')) {
            return 'El archivo debe ser una imagen.';
        }
        if (file.size > imageMaxBytes) {
            return 'La imagen no puede superar los 5 MB.';
        }
        return null;
    }

    function validateField(field) {
        switch (field.name) {
            case 'player_name':
                return validateTextField(field.value, 'El nombre del jugador', 2, 80);
            case 'team':
                return validateTextField(field.value, 'El equipo', 2, 60);
            case 'league':
                return validateTextField(field.value, 'El nombre de la liga', 2, 60);
            case 'photographer':
                return validateTextField(field.value, 'El fotógrafo', 2, 80);
            case 'position':
                if (!field.value) return 'La posición es obligatoria.';
                return validPositions.includes(field.value)
                    ? null
                    : `La posición debe ser una de: ${validPositions.join(', ')}.`;
            case 'date_of_birth':
                return validateDateOfBirth(field);
            case 'description': {
                const description = field.value.trim();
                if (!description) return 'La descripción es obligatoria.';
                if (description.length < 20 || description.length > 2000) {
                    return 'La descripción debe tener entre 20 y 2000 caracteres.';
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
            const response = await fetch(`/players/check-name?${parameters.toString()}`);
            const data = await response.json();

            if (version !== nameCheckVersion || name !== nameField.value.trim()) {
                return false;
            }
            if (!response.ok || typeof data.exists !== 'boolean') {
                const message = Array.isArray(data.errors) && data.errors.length > 0
                    ? data.errors[0]
                    : 'No se pudo comprobar el nombre del jugador.';
                setFieldState(nameField, message);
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
                setFieldState(nameField, 'No se pudo comprobar el nombre del jugador.');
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

        toggleSpinner('submitSpinner', 'submitBtn', true);
        try {
            const formData = new FormData(event.target);
            const response = await fetch(form.action, {
                method: 'POST',
                body: formData
            });
            const data = await response.json();

            if (!response.ok) {
                showErrorModal(
                    data.errors || data.error || 'No se pudieron guardar los datos del jugador.'
                );
                return;
            }
            if (!data.success || !data.id) {
                showErrorModal('El servidor no devolvió los datos del jugador guardado.');
                return;
            }

            window.location = `/player/${encodeURIComponent(data.id)}`;
        } catch (error) {
            console.error('Could not submit the player form:', error);
            showErrorModal('No se pudo guardar el jugador. Inténtalo de nuevo.');
        } finally {
            toggleSpinner('submitSpinner', 'submitBtn', false);
        }
    });
});
