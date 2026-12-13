import { authClient } from './auth-client.js'
import { authFetch, loadAuthedImage } from './auth-token.js'

const form = document.querySelector('#profile-form')
const error = document.querySelector('#profile-error')
const usernameField = document.querySelector('#profile-username')
const nameInput = document.querySelector('#profile-name')
const bio = document.querySelector('#profile-bio')
const bioCount = document.querySelector('#bio-count')
const photoInput = document.querySelector('#profile-photo')
const avatarDrop = document.querySelector('#avatar-drop')
const avatarPreview = document.querySelector('#avatar-preview')
const avatarPlaceholder = document.querySelector('#avatar-placeholder')
const removeAvatar = document.querySelector('#remove-avatar')
const deleteAccountButton = document.querySelector('#delete-account-button')
const deleteAccountDialog = document.querySelector('#delete-account-dialog')
const deleteAccountForm = document.querySelector('#delete-account-form')
const deleteAccountPassword = document.querySelector('#delete-account-password')
const deleteAccountError = document.querySelector('#delete-account-error')
const cancelDeleteAccount = document.querySelector('#cancel-delete-account')
const confirmDeleteAccount = document.querySelector('#confirm-delete-account')
let pendingAvatar = null
let avatarRemoved = false
let currentUser = null

function showError(message) {
    error.textContent = message
}

bio.addEventListener('input', () => {
    bioCount.textContent = `${bio.value.length} / 160`
})

async function loadProfile() {
    const result = await authClient.getSession()
    const user = result.data?.user
    if (!user) {
        const redirect = encodeURIComponent('/profile.html')
        window.location.replace(`/login.html?redirect=${redirect}`)
        return
    }
    currentUser = user
    usernameField.value = user.displayUsername || user.username || ''
    nameInput.value = user.name || ''
    bio.value = user.bio || ''
    bioCount.textContent = `${bio.value.length} / 160`

    pendingAvatar = null
    avatarRemoved = false
    photoInput.value = ''
    if (user.avatarKey) {
        loadAuthedImage(avatarPreview, `/api/photos/avatars/${encodeURIComponent(user.id)}`)
        avatarPreview.hidden = false
        avatarPlaceholder.hidden = true
        removeAvatar.hidden = false
    } else {
        avatarPreview.removeAttribute('src')
        avatarPreview.hidden = true
        avatarPlaceholder.hidden = false
        removeAvatar.hidden = true
    }
}

function setAvatarPreview(file) {
    const url = URL.createObjectURL(file)
    avatarPreview.src = url
    avatarPreview.hidden = false
    avatarPlaceholder.hidden = true
    removeAvatar.hidden = false
}

async function resizeSquare(file, size = 256) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Choose a JPG, PNG or WebP image.')
    }
    if (file.size > 1024 * 1024) {
        throw new Error('Profile photo must be 1 MB or smaller.')
    }
    const bitmap = await createImageBitmap(file)
    const side = Math.min(bitmap.width, bitmap.height)
    const sx = (bitmap.width - side) / 2
    const sy = (bitmap.height - side) / 2
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    context.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) throw new Error('This photo could not be processed.')
    if (blob.size > 1024 * 1024) throw new Error('Profile photo must be 1 MB or smaller.')
    return blob
}

avatarDrop.addEventListener('click', () => photoInput.click())
avatarDrop.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        photoInput.click()
    }
})
avatarDrop.addEventListener('dragover', event => event.preventDefault())
avatarDrop.addEventListener('drop', event => {
    event.preventDefault()
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    const transfer = new DataTransfer()
    transfer.items.add(file)
    photoInput.files = transfer.files
    photoInput.dispatchEvent(new Event('change'))
})

photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0]
    if (!file) return
    try {
        pendingAvatar = await resizeSquare(file)
        avatarRemoved = false
        setAvatarPreview(pendingAvatar)
        showError('')
    } catch (caught) {
        pendingAvatar = null
        showError(caught.message)
    }
})

removeAvatar.addEventListener('click', () => {
    pendingAvatar = null
    avatarRemoved = true
    photoInput.value = ''
    avatarPreview.removeAttribute('src')
    avatarPreview.hidden = true
    avatarPlaceholder.hidden = false
    removeAvatar.hidden = true
})

deleteAccountButton.addEventListener('click', () => {
    deleteAccountError.textContent = ''
    deleteAccountForm.reset()
    deleteAccountDialog.showModal()
    deleteAccountPassword.focus()
})

cancelDeleteAccount.addEventListener('click', () => deleteAccountDialog.close())

deleteAccountForm.addEventListener('submit', async event => {
    event.preventDefault()
    deleteAccountError.textContent = ''
    confirmDeleteAccount.disabled = true
    confirmDeleteAccount.textContent = 'Deleting…'

    try {
        const response = await fetch('/api/profile/account', {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: deleteAccountPassword.value })
        })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Your account could not be deleted.')

        deleteAccountDialog.close()
        window.location.assign('/')
    } catch (caught) {
        deleteAccountError.textContent = caught.message || 'Your account could not be deleted.'
    } finally {
        confirmDeleteAccount.disabled = false
        confirmDeleteAccount.textContent = 'Delete account'
    }
})

form.addEventListener('submit', async event => {
    event.preventDefault()
    showError('')
    const submit = form.querySelector('[type="submit"]')
    submit.disabled = true
    submit.textContent = 'Saving…'

    try {
        const name = nameInput.value.trim()
        if (name.length < 2 || name.length > 30) throw new Error('Preferred name must be between 2 and 30 characters.')
        if (bio.value.trim().length > 160) throw new Error('Bio must be at most 160 characters.')

        const result = await authClient.updateUser({ name, bio: bio.value.trim() })
        if (result.error) throw result.error

        if (pendingAvatar) {
            const response = await authFetch('/api/profile/avatar', {
                method: 'PUT',
                headers: { 'Content-Type': pendingAvatar.type },
                body: pendingAvatar
            })
            const payload = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(payload.error || 'The profile photo could not be saved.')
        } else if (avatarRemoved) {
            const response = await authFetch('/api/profile/avatar', {
                method: 'DELETE'
            })
            const payload = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(payload.error || 'The profile photo could not be removed.')
        }

        window.location.assign('/')
    } catch (caught) {
        showError(caught.message || 'Your profile could not be saved.')
    } finally {
        submit.disabled = false
        submit.textContent = 'Save'
    }
})

loadProfile()

// Coming back with the browser's Back button restores this page from a cache
// as it was when it was left; reload the saved profile instead.
window.addEventListener('pageshow', event => {
    if (event.persisted) loadProfile()
})
