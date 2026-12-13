// Express app serving every /api/* route. Loaded by the Netlify function in
// backend/functions/api.mjs, or run directly as a local Node server.
import express from 'express'
import { toNodeHandler } from 'better-auth/node'
import { auth } from './auth.js'
import { cafesRouter } from './routes/cafes.js'
import { collectionRouter } from './routes/collection.js'
import { preferencesRouter } from './routes/preferences.js'
import { profileRouter } from './routes/profile.js'
import { photosRouter } from './routes/photos.js'
import { photoUploadsRouter } from './routes/photoUploads.js'

export const app = express()

app.disable('x-powered-by')
app.all('/api/auth/*splat', toNodeHandler(auth))
app.use(express.json({ limit: '10kb' }))
app.use('/api/profile', photoUploadsRouter)
app.use('/api/collection', photoUploadsRouter)
app.use('/api/photos', photosRouter)
app.use('/api', cafesRouter)
app.use('/api/collection', collectionRouter)
app.use('/api/preferences', preferencesRouter)
app.use('/api/profile', profileRouter)
app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API route not found.' })
})

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)

    const status = error.status
        ?? (error.type === 'entity.too.large' ? 413
            : error.type === 'entity.parse.failed' ? 400
                : 500)

    if (status >= 500) {
        console.error('API request failed:', error)
    }

    res.status(status).json({
        error: status === 413
            ? 'Request body is too large.'
            : status === 400
                ? 'Request body must contain valid JSON.'
                : 'Unable to process the request. Check the server logs.'
    })
})
