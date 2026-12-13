export function getConfig() {
    const mongodbUri = process.env.MONGODB_URI?.trim()
    if (!mongodbUri) {
        throw new Error('MONGODB_URI is not configured')
    }

    const port = Number(process.env.PORT ?? 3000)
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('PORT must be an integer between 1 and 65535')
    }

    const isProduction = Boolean(process.env.NETLIFY && process.env.NETLIFY_DEV !== 'true')
    const betterAuthUrl = process.env.BETTER_AUTH_URL?.trim()
        || (process.env.NETLIFY_DEV === 'true'
            ? 'http://localhost:8888'
            : isProduction
                ? process.env.URL?.trim() || 'https://your-site.netlify.app'
                : 'http://localhost:3000')
    const betterAuthSecret = process.env.BETTER_AUTH_SECRET?.trim()
        || (isProduction ? '' : 'local-development-only-secret-change-me-32')

    return {
        mongodbUri,
        cafeDatabase: process.env.CAFE_DATABASE?.trim() || 'cafe_list',
        cafeCollection: process.env.CAFE_COLLECTION?.trim() || 'cafe list',
        userInputDatabase: process.env.USER_INPUT_DATABASE?.trim() || 'user_input',
        userInputCollection: process.env.USER_INPUT_COLLECTION?.trim() || 'user input',
        port,
        betterAuthUrl,
        betterAuthSecret,
        secureCookies: Boolean(process.env.NETLIFY || process.env.NODE_ENV === 'production')
    }
}
