import assert from 'node:assert/strict'
import test from 'node:test'
import { validateProfile } from './profile.js'

test('validates and trims profile display name and bio', () => {
    assert.deepEqual(validateProfile({
        name: '  Jamie Chen  ',
        bio: '  Quiet cafés and good books.  '
    }), {
        valid: true,
        value: {
            name: 'Jamie Chen',
            bio: 'Quiet cafés and good books.'
        }
    })
})

test('rejects invalid display names and long bios', () => {
    assert.equal(validateProfile({ name: ' J ', bio: '' }).valid, false)
    assert.equal(validateProfile({ name: 'x'.repeat(31), bio: '' }).valid, false)
    assert.equal(validateProfile({ name: 'Jamie', bio: 'x'.repeat(161) }).valid, false)
    assert.equal(validateProfile({ name: 42, bio: '' }).valid, false)
    assert.equal(validateProfile(null).valid, false)
})
