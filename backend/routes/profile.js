import express from 'express'
import { fromNodeHeaders } from 'better-auth/node'
import { getStore } from '@netlify/blobs'
import { auth } from '../auth.js'
import { getConfig } from '../config/environment.js'
import { getPreferenceCollection } from '../database/preferences.js'
import { requireUser } from '../middleware/requireUser.js'
import { validateProfile } from '../validation/profile.js'

export const profileRouter = express.Router()

profileRouter.use(requireUser)

profileRouter.put('/', async (req, res) => {
    const result = validateProfile(req.body)
    if (!result.valid) {
        return res.status(400).json({ error: result.error })
    }

    try {
        const updated = await auth.api.updateUser({
            body: result.value,
            headers: fromNodeHeaders(req.headers)
        })

        res.json({
            username: updated.user?.username ?? req.user.username ?? null,
            name: updated.user?.name ?? result.value.name,
            bio: updated.user?.bio ?? result.value.bio,
            avatarKey: updated.user?.avatarKey ?? req.user.avatarKey ?? null
        })
    } catch (error) {
        console.error('Unable to update profile:', error)
        res.status(400).json({ error: 'Your profile could not be saved. Please try again.' })
    }
})

profileRouter.delete('/account', async (req, res) => {
    const password = req.body?.password
    if (typeof password !== 'string' || password.length === 0) {
        return res.status(400).json({ error: 'Enter your password to delete your account.' })
    }

    const config = getConfig()
    let preferences
    let savedCafes
    try {
        preferences = await getPreferenceCollection(config)
        savedCafes = await preferences.find(
            { userId: req.user.id },
            { projection: { _id: 0, cafeId: 1 } }
        ).toArray()
    } catch (error) {
        console.error('Unable to prepare account data for deletion:', error)
        return res.status(500).json({ error: 'Your account could not be deleted. Please try again.' })
    }

    try {
        await auth.api.deleteUser({
            body: { password },
            headers: fromNodeHeaders(req.headers)
        })
    } catch (error) {
        const status = error.statusCode ?? error.status
        if (status === 400 || status === 401) {
            return res.status(400).json({ error: 'Your password could not be confirmed. Check it and try again.' })
        }

        console.error('Unable to delete account:', error)
        return res.status(500).json({ error: 'Your account could not be deleted. Please try again.' })
    }

    try {
        await preferences.deleteMany({ userId: req.user.id })

        if (process.env.NETLIFY || process.env.NETLIFY_DEV) {
            const store = getStore({ name: 'photos', consistency: 'strong' })
            await store.delete(`avatars/${req.user.id}`)
            await Promise.all(savedCafes.map(({ cafeId }) =>
                store.delete(`cafe-photos/${req.user.id}/${cafeId}`)
            ))
        }

        res.json({ deleted: true })
    } catch (error) {
        console.error('Account was deleted, but saved data cleanup failed:', error)
        res.status(500).json({
            error: 'Your account was deleted, but some saved data could not be removed. Please contact support.'
        })
    }
})
