import { authClient } from './auth-client.js'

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
        const result = await authClient.signIn.email({
            email: String(formData.get('email')).trim(),
            password: String(formData.get('password')),
            rememberMe: true
        })
        if (result.error) throw result.error

        const redirect = new URLSearchParams(window.location.search).get('redirect')
        window.location.assign(redirect?.startsWith('/') ? redirect : '/')
    } catch (authError) {
        const message = authError?.message?.toLowerCase() ?? ''
        error.textContent = message.includes('invalid')
            ? 'Email or password is incorrect.'
            : 'We could not log you in. Please check your details and try again.'
    } finally {
        submit.disabled = false
        submit.textContent = 'Log in'
    }
})
