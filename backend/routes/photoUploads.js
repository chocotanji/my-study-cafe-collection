import express from 'express'
import { ObjectId } from 'mongodb'
import { getStore } from '@netlify/blobs'
import { getConfig } from '../config/environment.js'
import { connectToDatabase } from '../database/connect.js'
import { isValidCafeId } from '../database/cafeIds.js'
import { getPreferenceCollection } from '../database/preferences.js'
import { requireUser } from '../middleware/requireUser.js'
import {
    MAX_CAFE_PHOTOS,
    cafePhotoKey,
    ensurePhotoList,
    isValidPhotoId,
    newPhotoId,
    publicPhotoList
} from '../database/cafePhotos.js'
import {
    AVATAR_MAX_BYTES,
    CAFÉ_PHOTO_MAX_BYTES,
    validateImage
} from '../validation/image.js'

export const photoUploadsRouter = express.Router()

photoUploadsRouter.use(requireUser)
photoUploadsRouter.use(express.raw({
    type: '*/*',
    limit: '3mb'
}))

function validateUploadHeaders(req, res, maximumBytes) {
    const headerType = req.headers['content-type']?.split(';')[0].trim().toLowerCase()
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(headerType)) {
        res.status(415).json({ error: 'Unsupported image type. Use JPEG, PNG or WebP.' })
        return false
    }
    if (req.body && req.body.length > maximumBytes) {
        res.status(413).json({
            error: `Image is too large. Maximum size is ${maximumBytes / (1024 * 1024)} MB.`
        })
        return false
    }
    return true
}

// Better Auth's MongoDB adapter stores each user's id as an ObjectId in `_id`,
// while the session exposes it as a string. Match either form.
function userFilter(userId) {
    const ids = [userId]
    if (ObjectId.isValid(userId)) ids.push(new ObjectId(userId))
    return { _id: { $in: ids } }
}

function getPhotoStore() {
    if (!process.env.NETLIFY && !process.env.NETLIFY_DEV) return null
    return getStore({ name: 'photos', consistency: 'strong' })
}

photoUploadsRouter.put('/avatar', async (req, res) => {
    if (!validateUploadHeaders(req, res, AVATAR_MAX_BYTES)) return
    const result = validateImage(req.body, AVATAR_MAX_BYTES)
    if (!result.valid) return res.status(result.status).json({ error: result.error })
    if (result.contentType !== req.headers['content-type']?.split(';')[0].trim().toLowerCase()) {
        return res.status(415).json({ error: 'The image content does not match its declared type.' })
    }

    const store = getPhotoStore()
    if (!store) {
        return res.status(503).json({ error: 'Photo uploads require Netlify Blobs. Run `npm run dev:netlify` for photo features.' })
    }

    try {
        const key = `avatars/${req.user.id}`
        await store.set(key, req.body, { metadata: { contentType: result.contentType } })

        const config = getConfig()
        const db = await connectToDatabase(config.userInputDatabase)
        const updated = await db.collection('user').updateOne(
            userFilter(req.user.id),
            { $set: { avatarKey: key } }
        )
        if (updated.matchedCount === 0) {
            throw new Error('No user record matched the session user')
        }

        res.set('Cache-Control', 'private, no-store')
        res.json({ avatarKey: key })
    } catch (error) {
        console.error('Unable to save avatar:', error)
        res.status(503).json({ error: 'Photo storage is unavailable. Please try again.' })
    }
})

photoUploadsRouter.delete('/avatar', async (req, res) => {
    const store = getPhotoStore()
    if (store) {
        try {
            await store.delete(`avatars/${req.user.id}`)
        } catch (error) {
            console.error('Unable to delete avatar:', error)
        }
    }

    const config = getConfig()
    const db = await connectToDatabase(config.userInputDatabase)
    await db.collection('user').updateOne(
        userFilter(req.user.id),
        { $set: { avatarKey: null } }
    )
    res.set('Cache-Control', 'private, no-store')
    res.json({ avatarKey: null })
})

// Café profile photos: up to MAX_CAFE_PHOTOS per profile.
async function findOwnedProfile(req, cafeId) {
    const config = getConfig()
    const preferences = await getPreferenceCollection(config)
    const profile = await preferences.findOne({
        userId: req.user.id,
        cafeId,
        inCollection: { $ne: false }
    })
    return { preferences, profile }
}

// Add one photo to a café profile.
photoUploadsRouter.post('/:cafeId/photos', async (req, res) => {
    const cafeId = req.params.cafeId
    if (!isValidCafeId(cafeId)) {
        return res.status(400).json({ error: 'Cafe ID is invalid.' })
    }

    if (!validateUploadHeaders(req, res, CAFÉ_PHOTO_MAX_BYTES)) return
    const result = validateImage(req.body, CAFÉ_PHOTO_MAX_BYTES)
    if (!result.valid) return res.status(result.status).json({ error: result.error })
    if (result.contentType !== req.headers['content-type']?.split(';')[0].trim().toLowerCase()) {
        return res.status(415).json({ error: 'The image content does not match its declared type.' })
    }

    const { preferences, profile } = await findOwnedProfile(req, cafeId)
    if (!profile) return res.status(404).json({ error: 'Add this cafe to your list before uploading a photo.' })

    const store = getPhotoStore()
    if (!store) {
        return res.status(503).json({ error: 'Photo storage is unavailable. Please try again.' })
    }

    const userId = req.user.id
    const photos = await ensurePhotoList({ store, preferences, profile, userId, cafeId })
    if (photos.length >= MAX_CAFE_PHOTOS) {
        return res.status(409).json({ error: `A café profile can have up to ${MAX_CAFE_PHOTOS} photos.` })
    }

    const photoId = newPhotoId()
    const key = cafePhotoKey(userId, cafeId, photoId)
    try {
        await store.set(key, req.body, { metadata: { contentType: result.contentType } })
    } catch (error) {
        console.error('Unable to save cafe photo:', error)
        return res.status(503).json({ error: 'Photo storage is unavailable. Please try again.' })
    }

    // Only add the photo while the profile still has room, so parallel
    // uploads can never push it past the limit.
    const added = await preferences.findOneAndUpdate(
        {
            userId,
            cafeId,
            inCollection: { $ne: false },
            [`photos.${MAX_CAFE_PHOTOS - 1}`]: { $exists: false }
        },
        { $push: { photos: { id: photoId, createdAt: new Date() } } },
        { returnDocument: 'after', projection: { photos: 1 } }
    )

    if (!added) {
        await store.delete(key).catch(error => console.error('Unable to discard cafe photo:', error))
        return res.status(409).json({ error: `A café profile can have up to ${MAX_CAFE_PHOTOS} photos.` })
    }

    res.set('Cache-Control', 'private, no-store')
    res.status(201).json({ cafeId, photoId, photos: publicPhotoList(added.photos) })
})

// Remove one photo from a café profile.
photoUploadsRouter.delete('/:cafeId/photos/:photoId', async (req, res) => {
    const { cafeId, photoId } = req.params
    if (!isValidCafeId(cafeId)) {
        return res.status(400).json({ error: 'Cafe ID is invalid.' })
    }
    if (!isValidPhotoId(photoId)) {
        return res.status(400).json({ error: 'Photo ID is invalid.' })
    }

    const { preferences, profile } = await findOwnedProfile(req, cafeId)
    if (!profile) return res.status(403).json({ error: 'You can only remove a photo on your own cafe profile.' })

    const store = getPhotoStore()
    const userId = req.user.id
    await ensurePhotoList({ store, preferences, profile, userId, cafeId })

    const updated = await preferences.findOneAndUpdate(
        { userId, cafeId },
        { $pull: { photos: { id: photoId } } },
        { returnDocument: 'after', projection: { photos: 1 } }
    )

    if (store) {
        try {
            await store.delete(cafePhotoKey(userId, cafeId, photoId))
        } catch (error) {
            console.error('Unable to delete cafe photo:', error)
        }
    }
    res.set('Cache-Control', 'private, no-store')
    res.json({ cafeId, photoId, deleted: true, photos: publicPhotoList(updated?.photos) })
})
