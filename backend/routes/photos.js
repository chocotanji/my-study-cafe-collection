import express from 'express'
import { getStore } from '@netlify/blobs'
import { connectToDatabase } from '../database/connect.js'
import { getConfig } from '../config/environment.js'
import { requireUser } from '../middleware/requireUser.js'
import { isValidCafeId } from '../database/cafeIds.js'
import { getPreferenceCollection } from '../database/preferences.js'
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
        const contentType = metadata?.contentType || blob.type || 'application/octet-stream'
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

photosRouter.get('/cafe/:cafeId', async (req, res) => {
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
    if (!owned) return res.status(403).json({ error: 'You can only read a photo on your own cafe profile.' })

    await sendBlob(req, res, `cafe-photos/${req.user.id}/${cafeId}`)
})
