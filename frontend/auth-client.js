import { createAuthClient } from 'https://esm.sh/better-auth@1.7.30/client'
import { getAuthToken, storeAuthTokenFrom } from './auth-token.js'

// Sends the stored session token with every auth request and saves the token
// returned on sign-up/log-in, so sessions work even where cookies are blocked
// (see auth-token.js).
export const authClient = createAuthClient({
    baseURL: window.location.origin,
    fetchOptions: {
        auth: {
            type: 'Bearer',
            token: () => getAuthToken() ?? undefined
        },
        onResponse(context) {
            storeAuthTokenFrom(context.response)
        }
    }
})
