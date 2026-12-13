import { fetchSessionUser, loadAuthedImage, signOut } from './auth-token.js'

const authContainer = document.querySelector('#header-auth')

function returnToCurrentPage() {
    // From the login or sign-up page itself, return to the home page after
    // authenticating rather than back to an auth page.
    if (/^\/(login|signup)(\.html)?\/?$/.test(window.location.pathname)) return '/'
    return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

function initials(name, username) {
    const source = typeof name === 'string' && name.trim()
        ? name.trim()
        : typeof username === 'string' ? username : ''
    return source
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase() ?? '')
        .join('')
        || 'B'
}

function setHeaderState(user) {
    window.beanAuth = { user: user ?? null }
    window.dispatchEvent(new CustomEvent('bean-auth-change', { detail: { user: user ?? null } }))

    authContainer.replaceChildren()
    if (!user) {
        const login = document.createElement('a')
        login.className = 'secondary-button header-login'
        login.href = `/login.html?redirect=${encodeURIComponent(returnToCurrentPage())}`
        login.textContent = 'Log in'

        const signup = document.createElement('a')
        signup.className = 'primary-button header-signup'
        signup.href = `/signup.html?redirect=${encodeURIComponent(returnToCurrentPage())}`
        signup.textContent = 'Sign up'

        authContainer.append(login, signup)
        return
    }

    const menuWrapper = document.createElement('div')
    menuWrapper.className = 'profile-menu'

    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'header-profile-button'
    button.setAttribute('aria-haspopup', 'menu')
    button.setAttribute('aria-expanded', 'false')
    button.setAttribute('aria-label', `Open account menu for ${user.name || user.displayUsername || user.username || 'your account'}`)

    // The profile picture and username together form one button that opens
    // the account menu (Profile / Log out).
    const avatar = document.createElement('span')
    avatar.className = 'header-avatar'
    avatar.setAttribute('aria-hidden', 'true')
    if (user.avatarKey) {
        const photo = document.createElement('img')
        photo.alt = ''
        loadAuthedImage(photo, `/api/photos/avatars/${encodeURIComponent(user.id)}`)
        avatar.append(photo)
    } else {
        avatar.textContent = initials(user.name, user.displayUsername || user.username)
    }
    button.append(avatar)

    const usernameText = user.displayUsername || user.username || user.name || ''
    if (usernameText) {
        const usernameLabel = document.createElement('span')
        usernameLabel.className = 'header-username'
        usernameLabel.textContent = usernameText
        usernameLabel.setAttribute('aria-hidden', 'true')
        button.title = usernameText
        button.append(usernameLabel)
    }

    const menu = document.createElement('div')
    menu.className = 'header-profile-menu'
    menu.setAttribute('role', 'menu')
    menu.hidden = true

    const profile = document.createElement('a')
    profile.href = '/profile.html'
    profile.setAttribute('role', 'menuitem')
    profile.textContent = 'Profile'

    const logout = document.createElement('button')
    logout.type = 'button'
    logout.setAttribute('role', 'menuitem')
    logout.textContent = 'Log out'
    logout.addEventListener('click', async () => {
        logout.disabled = true
        try {
            await signOut()
        } finally {
            window.location.assign('/')
        }
    })

    menu.append(profile, logout)

    function closeMenu({ returnFocus = false } = {}) {
        menu.hidden = true
        button.setAttribute('aria-expanded', 'false')
        if (returnFocus) button.focus()
    }

    button.addEventListener('click', () => {
        const opening = menu.hidden
        menu.hidden = !opening
        button.setAttribute('aria-expanded', String(opening))
        if (opening) profile.focus()
    })

    button.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') {
            event.preventDefault()
            menu.hidden = false
            button.setAttribute('aria-expanded', 'true')
            profile.focus()
        }
    })

    menu.addEventListener('keydown', event => {
        const items = [...menu.querySelectorAll('[role="menuitem"]:not([disabled])')]
        const index = items.indexOf(document.activeElement)
        if (event.key === 'Escape') {
            event.preventDefault()
            closeMenu({ returnFocus: true })
        } else if (event.key === 'ArrowDown') {
            event.preventDefault()
            items[(index + 1) % items.length]?.focus()
        } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            items[(index - 1 + items.length) % items.length]?.focus()
        }
    })

    document.addEventListener('click', event => {
        if (!menuWrapper.contains(event.target)) closeMenu()
    })

    menuWrapper.append(button, menu)
    authContainer.append(menuWrapper)

}

async function loadHeaderAuth() {
    authContainer.setAttribute('aria-busy', 'true')
    try {
        setHeaderState(await fetchSessionUser())
    } catch {
        setHeaderState(null)
    } finally {
        authContainer.removeAttribute('aria-busy')
    }
}

loadHeaderAuth()

// The profile page announces a saved profile so the header avatar and name
// update without reloading the page.
window.addEventListener('profile-updated', () => loadHeaderAuth())

// Pages restored with the browser's Back/Forward buttons come from a cache
// and would otherwise show the account as it was when the page was left
// (for example, before a new profile photo was saved).
window.addEventListener('pageshow', event => {
    if (event.persisted) loadHeaderAuth()
})
