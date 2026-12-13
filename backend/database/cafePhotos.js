import { randomBytes } from 'node:crypto'

// Each café profile can hold up to this many photos. The list of photo IDs is
// stored on the profile document (`photos`), and every image is its own blob.
export const MAX_CAFE_PHOTOS = 6

// Photos uploaded before multiple photos were supported were stored under a
// single key per café. That photo is kept and listed with this ID.
const LEGACY_PHOTO_ID = 'legacy'
const photoIdPattern = /^(?:[a-f0-9]{24}|legacy)$/

export function isValidPhotoId(photoId) {
    return typeof photoId === 'string' && photoIdPattern.test(photoId)
}

export function newPhotoId() {
    return randomBytes(12).toString('hex')
}

function legacyPhotoKey(userId, cafeId) {
    return `cafe-photos/${userId}/${cafeId}`
}

export function cafePhotoKey(userId, cafeId, photoId) {
    return photoId === LEGACY_PHOTO_ID
        ? legacyPhotoKey(userId, cafeId)
        : `cafe-photos/${userId}/${cafeId}/${photoId}`
}

export function publicPhotoList(photos) {
    return (Array.isArray(photos) ? photos : []).map(({ id }) => ({ id }))
}

// Returns the profile's photo list. Profiles that predate the list get one
// built on first use: their single legacy photo, if it exists, becomes the
// first entry.
export async function ensurePhotoList({ store, preferences, profile, userId, cafeId }) {
    if (Array.isArray(profile.photos)) return profile.photos

    let photos = []
    if (store) {
        try {
            const legacy = await store.getMetadata(legacyPhotoKey(userId, cafeId))
            if (legacy) photos = [{ id: LEGACY_PHOTO_ID, createdAt: null }]
        } catch (error) {
            console.error('Unable to check for an existing cafe photo:', error)
            return []
        }
    }

    await preferences.updateOne(
        { userId, cafeId, photos: { $exists: false } },
        { $set: { photos } }
    )
    const updated = await preferences.findOne({ userId, cafeId }, { projection: { photos: 1 } })
    return Array.isArray(updated?.photos) ? updated.photos : photos
}

// Keys of every blob that may belong to a profile, for clean-up on removal.
export function allCafePhotoKeys(userId, cafeId, photos) {
    const keys = new Set([legacyPhotoKey(userId, cafeId)])
    for (const { id } of Array.isArray(photos) ? photos : []) {
        if (isValidPhotoId(id)) keys.add(cafePhotoKey(userId, cafeId, id))
    }
    return [...keys]
}
