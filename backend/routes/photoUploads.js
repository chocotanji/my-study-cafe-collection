import express from 'express'
import { getStore } from '@netlify/blobs'
import { getConfig } from '../config/environment.js'
import { connectToDatabase } from '../database/connect.js'
import { isValidCafeId } from '../database/cafeIds.js'
import { getPreferenceCollection } from '../database/preferences.js'
import { requireUser } from '../middleware/requireUser.js'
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
        await db.collection('user').updateOne(
            { $or: [{ id: req.user.id }, { _id: req.user.id }] },
            { $set: { avatarKey: key } }
        )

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
        { $or: [{ id: req.user.id }, { _id: req.user.id }] },
        { $set: { avatarKey: null } }
    )
    res.set('Cache-Control', 'private, no-store')
    res.json({ avatarKey: null })
})

photoUploadsRouter.put('/:cafeId/photo', async (req, res) => {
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

    const config = getConfig()
    const preferences = await getPreferenceCollection(config)
    const owned = await preferences.findOne({
        userId: req.user.id,
        cafeId,
        inCollection: { $ne: false }
    })
    if (!owned) return res.status(404).json({ error: 'Add this cafe to your list before uploading a photo.' })

    const store = getPhotoStore()
    if (!store) {
        return res.status(503).json({ error: 'Photo uploads require Netlify Blobs. Run `npm run dev:netlify` for photo features.' })
    }

    try {
        await store.set(
            `cafe-photos/${req.user.id}/${cafeId}`,
            req.body,
            { metadata: { contentType: result.contentType } }
        )
        res.set('Cache-Control', 'private, no-store')
        res.json({ cafeId, photoKey: `cafe-photos/${req.user.id}/${cafeId}` })
    } catch (error) {
        console.error('Unable to save cafe photo:', error)
        res.status(503).json({ error: 'Photo storage is unavailable. Please try again.' })
    }
})

photoUploadsRouter.delete('/:cafeId/photo', async (req, res) => {
    const cafeId = req.params.cafeId
    if (!isValidCafeId(cafeId)) {
        return res.status(400).json({ error: 'Cafe ID is invalid.' })
    }

    const config = getConfig()
    const preferences = await getPreferenceCollection(config)
    const owned = await preferences.findOne({
        userId: req.user.id,
        cafeId,
        inCollection: { $ne: false }
    })
    if (!owned) return res.status(403).json({ error: 'You can only remove a photo on your own cafe profile.' })

    const store = getPhotoStore()
    if (store) {
        try {
            await store.delete(`cafe-photos/${req.user.id}/${cafeId}`)
        } catch (error) {
            console.error('Unable to delete cafe photo:', error)
        }
    }
    res.set('Cache-Control', 'private, no-store')
    res.json({ cafeId, deleted: true })
})
