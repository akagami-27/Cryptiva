'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

test('frontend upload error messages are mapped to safe actionable guidance', async () => {
    const { getUploadErrorDetails } = await import('../client/src/utils/uploadErrors.js');
    const expected = {
        UNSUPPORTED_FILE_TYPE: 'Unsupported file type',
        FILE_TOO_LARGE: 'File is too large',
        EMPTY_FILE: 'Empty file',
        INVALID_FILE_FORMAT: 'Invalid file format',
        MALWARE_DETECTED: 'Security scan failed',
        STORAGE_UNAVAILABLE: 'Upload service unavailable',
        UPLOAD_FAILED: 'Upload unsuccessful'
    };

    for (const [code, title] of Object.entries(expected)) {
        const details = getUploadErrorDetails(code);
        assert.equal(details.title, title);
        assert.ok(details.message.length > 0);
        assert.ok(details.action.length > 0);
    }
});

test('unknown backend error codes use a generic message without internal details', async () => {
    const { getUploadErrorDetails } = await import('../client/src/utils/uploadErrors.js');
    const details = getUploadErrorDetails('PRIVATE_DATABASE_EXCEPTION');

    assert.equal(details.title, 'Upload unsuccessful');
    assert.doesNotMatch(JSON.stringify(details), /PRIVATE_DATABASE_EXCEPTION|stack|internal/i);
});