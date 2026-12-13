// Where to go after logging in (new sign-ups always go to their profile). Only
// same-site paths are honoured, and never the login or sign-up pages themselves, so a successful
// log-in always lands on a real page (the home page by default).
export function getPostAuthRedirect() {
    const target = new URLSearchParams(window.location.search).get('redirect')
    if (!target || !target.startsWith('/') || target.startsWith('//')) return '/'

    const path = target.split(/[?#]/)[0].replace(/\.html$/, '').replace(/\/$/, '')
    if (['/login', '/signup'].includes(path)) return '/'

    return target
}
