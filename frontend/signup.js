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
    const username = String(formData.get('username')).trim()
    const name = String(formData.get('name')).trim()
    const passwordValue = String(formData.get('password'))
    if (name.length < 2 || name.length > 30) {
        error.textContent = 'Preferred name must be between 2 and 30 characters.'
        submit.disabled = false
        submit.textContent = 'Sign up'
        return
    }
    if (!/^[A-Za-z0-9_.]{3,30}$/.test(username)) {
        error.textContent = 'Username must be 3–30 letters, numbers, underscores or dots.'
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
        // No email is collected; the server assigns an internal placeholder.
        const result = await authClient.signUp.email({
            username,
            name,
            password: passwordValue
        })
        if (result.error) throw result.error

        // New accounts start on their profile so they can add a photo and
        // check their details before exploring cafés.
        window.location.assign('/profile.html')
    } catch (authError) {
        const message = authError?.message?.toLowerCase() ?? ''
        error.textContent = message.includes('taken') || message.includes('exist')
            ? 'That username is already taken. Try another, or log in.'
            : authError?.message
                ? `We could not create your account: ${authError.message}`
                : 'We could not create your account. Please check your details and try again.'
    } finally {
        submit.disabled = false
        submit.textContent = 'Sign up'
    }
})
