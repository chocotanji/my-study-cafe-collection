import { betterAuth } from 'better-auth'
import { mongodbAdapter } from '@better-auth/mongo-adapter'
import { bearer } from 'better-auth/plugins/bearer'
import { username } from 'better-auth/plugins/username'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { getLiveClient, getLiveDatabase } from './database/connect.js'
import { getConfig } from './config/environment.js'

const config = getConfig()
// No top-level await here: the function bundler cannot compile it, and the
// MongoDB driver connects on its own when Better Auth first queries it. The
// live handles recover automatically if a connection attempt fails.
const client = getLiveClient()
const db = getLiveDatabase(config.userInputDatabase)

// Accounts are identified by username; nobody enters an email address. Better
// Auth still needs an email internally, so sign-ups get a unique placeholder
// on a reserved domain that never receives mail.
export const PLACEHOLDER_EMAIL_DOMAIN = 'users.beanthere.invalid'

const requireUsernameOnSignUp = createAuthMiddleware(async ctx => {
    if (ctx.path !== '/sign-up/email') return

    const body = ctx.body ?? {}
    const name = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
    if (!name) {
        throw new APIError('BAD_REQUEST', { message: 'Please choose a username.' })
    }

    return {
        context: {
            body: {
                ...body,
                username: name,
                email: `${name}@${PLACEHOLDER_EMAIL_DOMAIN}`
            }
        }
    }
})

export const auth = betterAuth({
    secret: config.betterAuthSecret,
    baseURL: config.betterAuthUrl,
    database: mongodbAdapter(db, { client }),
    // Also accept the session as an `Authorization: Bearer` token, so log-ins
    // keep working where the browser blocks cookies (for example when the
    // site is shown inside another page).
    // The username plugin adds a unique `username` field and the
    // /sign-in/username endpoint.
    plugins: [bearer(), username()],
    hooks: {
        before: requireUsernameOnSignUp
    },
    emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        minPasswordLength: 8
    },
    advanced: {
        useSecureCookies: config.secureCookies,
        // Accept sign-up/log-in requests from any origin (custom domains,
        // deploy previews, embeds) instead of only an allow-list of site
        // addresses. Redirect URLs are still validated (disableOriginCheck
        // stays off) to avoid open redirects. Session cookies remain
        // SameSite=Lax, so other sites still can't use a visitor's session.
        disableCSRFCheck: true
    },
    user: {
        deleteUser: {
            enabled: true
        },
        additionalFields: {
            bio: {
                type: 'string',
                required: false,
                defaultValue: '',
                input: true
            },
            avatarKey: {
                type: 'string',
                required: false,
                input: false,
                returned: true
            }
        }
    }
})
