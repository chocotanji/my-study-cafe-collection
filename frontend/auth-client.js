import { createAuthClient } from 'https://esm.sh/better-auth@1.7.30/client'

export const authClient = createAuthClient({
    baseURL: window.location.origin
})
