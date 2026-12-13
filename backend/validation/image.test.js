import assert from 'node:assert/strict'
import test from 'node:test'
import { detectImageType, validateImage } from './image.js'

test('detects supported image formats from magic bytes', () => {
    assert.equal(detectImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg')
    assert.equal(detectImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png')
    assert.equal(detectImageType(Uint8Array.from([
        0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50
    ])), 'image/webp')
})

test('rejects SVG GIF PDF and files over the limit', () => {
    assert.equal(detectImageType(Uint8Array.from([0x3c, 0x73, 0x76, 0x67])), null)
    assert.equal(detectImageType(Uint8Array.from([0x47, 0x49, 0x46, 0x38])), null)
    assert.equal(validateImage(Uint8Array.of(1, 2, 3), 10).status, 415)
    assert.equal(validateImage(new Uint8Array(3), 2).status, 413)
})
