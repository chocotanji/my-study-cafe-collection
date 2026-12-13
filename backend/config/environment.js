import { createHmac } from 'node:crypto'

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
                ? getNetlifyBaseUrlConfig()
                : 'http://localhost:3000')
    const betterAuthSecret = process.env.BETTER_AUTH_SECRET?.trim()
        || (isProduction
            ? deriveFallbackAuthSecret(mongodbUri)
            : 'local-development-only-secret-change-me-32')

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

function hostOf(url) {
    try {
        return url ? new URL(url).host : null
    } catch {
        return null
    }
}

// On Netlify the same function serves the production site, deploy previews
// and branch deploys, each on its own hostname. Better Auth derives its base
// URL from the incoming request and only accepts these known hosts, so
// sign-up and log-in work on every deploy instead of only one fixed URL.
// Used when Netlify does not provide the site name to the running function,
// so the list of allowed hosts can never end up empty.
const DEFAULT_SITE_NAME = 'my-study-cafe-collection'

function getNetlifyBaseUrlConfig() {
    const siteName = process.env.SITE_NAME?.trim() || DEFAULT_SITE_NAME
    const primaryUrl = process.env.URL?.trim()
    const allowedHosts = new Set(
        [primaryUrl, process.env.DEPLOY_PRIME_URL, process.env.DEPLOY_URL]
            .map(url => hostOf(url?.trim()))
            .filter(Boolean)
    )

    if (siteName) {
        allowedHosts.add(`${siteName}.netlify.app`)
        allowedHosts.add(`*--${siteName}.netlify.app`)
    }

    return {
        allowedHosts: [...allowedHosts],
        fallback: primaryUrl || (siteName ? `https://${siteName}.netlify.app` : undefined),
        protocol: 'https'
    }
}

let warnedAboutFallbackSecret = false

// PLACEHOLDER until BETTER_AUTH_SECRET is configured on Netlify.
// Better Auth refuses to start without a signing secret, which broke sign-up
// and log-in. Until the real variable is set, derive a stable key from the
// server-only MongoDB connection string so sessions keep working across
// function restarts. Once BETTER_AUTH_SECRET is set it takes over
// automatically (existing log-ins are signed out once when that happens).
function deriveFallbackAuthSecret(mongodbUri) {
    if (!warnedAboutFallbackSecret) {
        warnedAboutFallbackSecret = true
        console.warn('BETTER_AUTH_SECRET is not set; using a fallback key derived from MONGODB_URI. Set BETTER_AUTH_SECRET to a random 32+ character value.')
    }

    return createHmac('sha256', mongodbUri)
        .update('beanthere-better-auth-fallback-secret-v1')
        .digest('base64')
}
