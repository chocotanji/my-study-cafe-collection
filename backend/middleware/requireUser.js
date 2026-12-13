import { fromNodeHeaders } from 'better-auth/node'
import { auth } from '../auth.js'

export async function requireUser(req, res, next) {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers)
        })

        if (!session?.user) {
            return res.status(401).json({ error: 'Please log in to continue.' })
        }

        req.user = session.user
        req.session = session.session
        res.set('Cache-Control', 'no-store')
        next()
    } catch (error) {
        console.error('Unable to read the current session:', error)
        res.status(401).json({ error: 'Please log in to continue.' })
    }
}
