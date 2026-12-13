import assert from 'node:assert/strict'
import test from 'node:test'
import { validateProfile } from './profile.js'

test('validates and trims the profile display name', () => {
    assert.deepEqual(validateProfile({ name: '  Jamie Chen  ' }), {
        valid: true,
        value: { name: 'Jamie Chen' }
    })
})

test('rejects invalid display names', () => {
    assert.equal(validateProfile({ name: ' J ' }).valid, false)
    assert.equal(validateProfile({ name: 'x'.repeat(31) }).valid, false)
    assert.equal(validateProfile({ name: 42 }).valid, false)
    assert.equal(validateProfile(null).valid, false)
})
