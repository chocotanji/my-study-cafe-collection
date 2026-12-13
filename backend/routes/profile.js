import express from 'express'
import { fromNodeHeaders } from 'better-auth/node'
import { auth } from '../auth.js'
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
