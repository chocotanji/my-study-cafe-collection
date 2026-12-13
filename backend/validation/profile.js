export const MIN_DISPLAY_NAME_LENGTH = 2
export const MAX_DISPLAY_NAME_LENGTH = 30

export function validateProfile(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { valid: false, error: 'Request body must be an object.' }
    }

    const name = typeof input.name === 'string' ? input.name.trim() : ''
    if (name.length < MIN_DISPLAY_NAME_LENGTH) {
        return { valid: false, error: 'Preferred name must be at least 2 characters.' }
    }
    if (name.length > MAX_DISPLAY_NAME_LENGTH) {
        return { valid: false, error: 'Preferred name must be at most 30 characters.' }
    }

    return { valid: true, value: { name } }
}
