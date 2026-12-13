// Session token support for browsers that block cookies.
//
// When the site is shown inside another page (for example a preview pane),
// browsers treat it as third-party and drop the session cookie, so a user
// who signs up or logs in appears logged out on the next page. The server
// also returns the session as a token (Better Auth's bearer plugin); it is
// kept in localStorage and sent as an Authorization header on API requests.
// Normal visits keep using the cookie as well.

const storageKey = 'beanthere_auth_token'

export function getAuthToken() {
    try {
        return localStorage.getItem(storageKey)
    } catch {
        return null
    }
}

export function clearAuthToken() {
    try {
        localStorage.removeItem(storageKey)
    } catch {
        // Storage unavailable; nothing to clear.
    }
}

export function storeAuthTokenFrom(response) {
    const token = response?.headers?.get('set-auth-token')
    if (!token) return
    try {
        localStorage.setItem(storageKey, token)
    } catch {
        // Storage unavailable; the cookie is the only session carrier.
    }
}

export function withAuthHeaders(headers) {
    const result = new Headers(headers)
    const token = getAuthToken()
    if (token && !result.has('authorization')) {
        result.set('authorization', `Bearer ${token}`)
    }
    return result
}

export async function authFetch(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: withAuthHeaders(options.headers),
        credentials: 'same-origin'
    })
    storeAuthTokenFrom(response)
    return response
}

// Reads the current user, or null. Clears a stored token the server no
// longer accepts so it is not sent again.
export async function fetchSessionUser() {
    const response = await authFetch('/api/auth/get-session')
    if (!response.ok) return null
    const payload = await response.json().catch(() => null)
    const user = payload?.user ?? null
    if (!user) clearAuthToken()
    return user
}

export async function signOut() {
    try {
        await authFetch('/api/auth/sign-out', { method: 'POST' })
    } finally {
        clearAuthToken()
    }
}

// <img src> cannot send an Authorization header, so protected images are
// fetched and shown from a blob URL instead. Returns true when it loaded.
export async function loadAuthedImage(img, url) {
    try {
        const response = await authFetch(url)
        if (!response.ok) {
            img.dispatchEvent(new Event('error'))
            return false
        }
        const blob = await response.blob()
        if (img.dataset.authedBlobUrl) URL.revokeObjectURL(img.dataset.authedBlobUrl)
        const objectUrl = URL.createObjectURL(blob)
        img.dataset.authedBlobUrl = objectUrl
        img.src = objectUrl
        return true
    } catch {
        img.dispatchEvent(new Event('error'))
        return false
    }
}
