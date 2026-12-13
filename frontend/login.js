import { authClient } from './auth-client.js'
import { getPostAuthRedirect } from './redirect.js'

const form = document.querySelector('#login-form')
const error = document.querySelector('#login-error')
const password = document.querySelector('#login-password')
const toggle = document.querySelector('.password-toggle')

toggle.addEventListener('click', () => {
    const showing = password.type === 'text'
    password.type = showing ? 'password' : 'text'
    toggle.textContent = showing ? 'Show' : 'Hide'
    toggle.setAttribute('aria-pressed', String(!showing))
})

form.addEventListener('submit', async event => {
    event.preventDefault()
    error.textContent = ''
    const submit = form.querySelector('[type="submit"]')
    submit.disabled = true
    submit.textContent = 'Logging in…'

    const formData = new FormData(form)
    try {
        // Accounts created before usernames existed can still log in with
        // their email address.
        const identifier = String(formData.get('username')).trim()
        const passwordValue = String(formData.get('password'))
        const result = identifier.includes('@')
            ? await authClient.signIn.email({ email: identifier, password: passwordValue, rememberMe: true })
            : await authClient.signIn.username({ username: identifier, password: passwordValue, rememberMe: true })
        if (result.error) throw result.error

        window.location.assign(getPostAuthRedirect())
    } catch (authError) {
        const message = authError?.message?.toLowerCase() ?? ''
        error.textContent = message.includes('invalid')
            ? 'Username or password is incorrect.'
            : 'We could not log you in. Please check your details and try again.'
    } finally {
        submit.disabled = false
        submit.textContent = 'Log in'
    }
})
