import { authClient } from './auth-client.js'

const form = document.querySelector('#signup-form')
const error = document.querySelector('#signup-error')
const password = document.querySelector('#signup-password')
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
    submit.textContent = 'Creating account…'

    const formData = new FormData(form)
    const name = String(formData.get('name')).trim()
    const passwordValue = String(formData.get('password'))
    if (name.length < 2 || name.length > 30) {
        error.textContent = 'Display name must be between 2 and 30 characters.'
        submit.disabled = false
        submit.textContent = 'Sign up'
        return
    }
    if (passwordValue.length < 8) {
        error.textContent = 'Password must be at least 8 characters.'
        submit.disabled = false
        submit.textContent = 'Sign up'
        return
    }

    try {
        const result = await authClient.signUp.email({
            name,
            email: String(formData.get('email')).trim(),
            password: passwordValue,
            bio: ''
        })
        if (result.error) throw result.error

        const redirect = new URLSearchParams(window.location.search).get('redirect')
        window.location.assign(redirect?.startsWith('/') ? redirect : '/')
    } catch (authError) {
        const message = authError?.message?.toLowerCase() ?? ''
        error.textContent = message.includes('exist')
            ? 'An account already exists for that email. Try logging in.'
            : 'We could not create your account. Please check your details and try again.'
    } finally {
        submit.disabled = false
        submit.textContent = 'Sign up'
    }
})
