import express from 'express'
import { getStore } from '@netlify/blobs'
import { connectToDatabase } from '../database/connect.js'
import { getConfig } from '../config/environment.js'
import { requireUser } from '../middleware/requireUser.js'
import { isValidCafeId } from '../database/cafeIds.js'
import { getPreferenceCollection } from '../database/preferences.js'
import {
    MAX_CAFE_PHOTOS,
    cafePhotoKey,
    ensurePhotoList,
    isValidPhotoId,
    publicPhotoList
} from '../database/cafePhotos.js'
import {
    AVATAR_MAX_BYTES,
    CAFÉ_PHOTO_MAX_BYTES,
    validateImage
} from '../validation/image.js'

export const photosRouter = express.Router()

photosRouter.use(requireUser)

function blobsUnavailable(error) {
    console.error('Netlify Blobs unavailable:', error)
    return 'Photo storage is unavailable. Local uploads require `npm run dev:netlify`.'
}

function getPhotoStore() {
    if (!process.env.NETLIFY && !process.env.NETLIFY_DEV) {
        return null
    }
    return getStore({ name: 'photos', consistency: 'strong' })
}

async function sendBlob(req, res, key) {
    const store = getPhotoStore()
    if (!store) {
        return res.status(503).json({ error: blobsUnavailable(new Error('Netlify Blobs environment missing')) })
    }

    try {
        const blob = await store.get(key, { type: 'blob' })
        if (!blob) return res.status(404).json({ error: 'Photo was not found.' })

        const metadata = await store.getMetadata(key)
        const contentType = metadata?.metadata?.contentType || blob.type || 'application/octet-stream'
        const arrayBuffer = await blob.arrayBuffer()
        res.set('Cache-Control', 'private, no-store')
        res.set('Content-Type', contentType)
        res.status(200).send(Buffer.from(arrayBuffer))
    } catch (error) {
        res.status(503).json({ error: blobsUnavailable(error) })
    }
}

photosRouter.get('/avatars/:userId', async (req, res) => {
    if (req.params.userId !== req.user.id) {
        return res.status(403).json({ error: 'You can only read your own avatar.' })
    }
    await sendBlob(req, res, `avatars/${req.user.id}`)
})

async function findOwnedProfile(req, res, cafeId) {
    if (!isValidCafeId(cafeId)) {
        res.status(400).json({ error: 'Cafe ID is invalid.' })
        return null
    }

    const config = getConfig()
    const preferences = await getPreferenceCollection(config)
    const profile = await preferences.findOne({
        userId: req.user.id,
        cafeId,
        inCollection: { $ne: false }
    })
    if (!profile) {
        res.status(403).json({ error: 'You can only read photos on your own cafe profile.' })
        return null
    }
    return { preferences, profile }
}

// List the photos on a café profile (up to MAX_CAFE_PHOTOS).
photosRouter.get('/cafe/:cafeId', async (req, res) => {
    const cafeId = req.params.cafeId
    const owned = await findOwnedProfile(req, res, cafeId)
    if (!owned) return

    const photos = await ensurePhotoList({
        store: getPhotoStore(),
        preferences: owned.preferences,
        profile: owned.profile,
        userId: req.user.id,
        cafeId
    })
    res.set('Cache-Control', 'private, no-store')
    res.json({ cafeId, maxPhotos: MAX_CAFE_PHOTOS, photos: publicPhotoList(photos) })
})

// Read one photo on a café profile.
photosRouter.get('/cafe/:cafeId/:photoId', async (req, res) => {
    const { cafeId, photoId } = req.params
    if (!isValidPhotoId(photoId)) {
        return res.status(400).json({ error: 'Photo ID is invalid.' })
    }
    const owned = await findOwnedProfile(req, res, cafeId)
    if (!owned) return

    await sendBlob(req, res, cafePhotoKey(req.user.id, cafeId, photoId))
})
