import { betterAuth } from 'better-auth'
import { mongodbAdapter } from '@better-auth/mongo-adapter'
import { connectToClient } from './database/connect.js'
import { getConfig } from './config/environment.js'

const config = getConfig()
const client = await connectToClient()
const db = client.db(config.userInputDatabase)

export const auth = betterAuth({
    secret: config.betterAuthSecret,
    baseURL: config.betterAuthUrl,
    database: mongodbAdapter(db, { client }),
    emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        minPasswordLength: 8
    },
    advanced: {
        useSecureCookies: config.secureCookies
    },
    user: {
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
