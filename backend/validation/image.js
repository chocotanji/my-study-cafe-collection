export const CAFÉ_PHOTO_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_MAX_BYTES = 1 * 1024 * 1024

export function detectImageType(bytes) {
    if (!(bytes instanceof Uint8Array)) return null

    if (
        bytes.length >= 3
        && bytes[0] === 0xff
        && bytes[1] === 0xd8
        && bytes[2] === 0xff
    ) return 'image/jpeg'

    if (
        bytes.length >= 8
        && bytes[0] === 0x89
        && bytes[1] === 0x50
        && bytes[2] === 0x4e
        && bytes[3] === 0x47
        && bytes[4] === 0x0d
        && bytes[5] === 0x0a
        && bytes[6] === 0x1a
        && bytes[7] === 0x0a
    ) return 'image/png'

    if (
        bytes.length >= 12
        && bytes[0] === 0x52
        && bytes[1] === 0x49
        && bytes[2] === 0x46
        && bytes[3] === 0x46
        && bytes[8] === 0x57
        && bytes[9] === 0x45
        && bytes[10] === 0x42
        && bytes[11] === 0x50
    ) return 'image/webp'

    return null
}

export function validateImage(bytes, maximumBytes) {
    if (!bytes || bytes.length === 0) {
        return { valid: false, status: 400, error: 'Choose a non-empty image file.' }
    }
    if (bytes.length > maximumBytes) {
        return {
            valid: false,
            status: 413,
            error: `Image is too large. Maximum size is ${maximumBytes / (1024 * 1024)} MB.`
        }
    }

    const contentType = detectImageType(bytes)
    if (!contentType) {
        return {
            valid: false,
            status: 415,
            error: 'Unsupported image type. Use JPEG, PNG or WebP.'
        }
    }

    return { valid: true, contentType }
}
