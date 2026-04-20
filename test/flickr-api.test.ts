import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { FlickrApiClient } from '../src/flickr-api.js';

// --- Helpers ---

const TEST_CONFIG = {
  apiKey: 'test-api-key',
  apiSecret: 'test-api-secret',
  accessToken: 'test-access-token',
  accessTokenSecret: 'test-access-token-secret',
};

function mockFetch(responseFactory: () => Promise<Response> | Response) {
  (global as any).fetch = async (..._args: any[]) => responseFactory();
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain' },
  });
}

// Save + restore global.fetch around each test
let originalFetch: typeof global.fetch;
beforeEach(() => {
  originalFetch = global.fetch;
});
afterEach(() => {
  global.fetch = originalFetch;
});

// ---------------------------------------------------------------------------
// a) callApi builds correct URL and headers
// ---------------------------------------------------------------------------
describe('searchPhotos', () => {
  test('calls fetch with correct query params', async () => {
    let capturedUrl: string | undefined;

    (global as any).fetch = async (url: string) => {
      capturedUrl = url;
      return jsonResponse({
        stat: 'ok',
        photos: { page: 1, pages: 1, perpage: 20, total: 0, photo: [] },
      });
    };

    const client = new FlickrApiClient(TEST_CONFIG);
    await client.searchPhotos({ text: 'sunset' });

    assert.ok(capturedUrl, 'fetch should have been called');
    const u = new URL(capturedUrl!);
    assert.equal(u.searchParams.get('method'), 'flickr.photos.search');
    assert.equal(u.searchParams.get('format'), 'json');
    assert.equal(u.searchParams.get('nojsoncallback'), '1');
    assert.equal(u.searchParams.get('user_id'), 'me');
    assert.equal(u.searchParams.get('text'), 'sunset');
    assert.ok(u.searchParams.get('extras')?.includes('url_sq'), 'extras should include url_sq');
  });
});

// ---------------------------------------------------------------------------
// b) callApi throws on stat=fail
// ---------------------------------------------------------------------------
describe('callApi error handling', () => {
  test('throws on stat=fail with code and message', async () => {
    mockFetch(() =>
      jsonResponse({ stat: 'fail', code: 1, message: 'Photo not found' })
    );

    const client = new FlickrApiClient(TEST_CONFIG);
    await assert.rejects(
      () => client.searchPhotos({}),
      (err: Error) => {
        assert.ok(err.message.includes('1'), 'error message should include code');
        assert.ok(err.message.includes('Photo not found'), 'error message should include message');
        return true;
      }
    );
  });
});

// ---------------------------------------------------------------------------
// c) callApi throws when not authenticated
// ---------------------------------------------------------------------------
describe('authentication guard', () => {
  test('throws Not authenticated when no tokens provided', async () => {
    const unauthConfig = { apiKey: 'test-key', apiSecret: 'test-secret' };
    const client = new FlickrApiClient(unauthConfig);

    await assert.rejects(
      () => client.searchPhotos({}),
      (err: Error) => {
        assert.ok(
          err.message.includes('Not authenticated'),
          `Expected "Not authenticated" but got: ${err.message}`
        );
        return true;
      }
    );
  });
});

// ---------------------------------------------------------------------------
// d) uploadPhoto parses XML response
// ---------------------------------------------------------------------------
describe('uploadPhoto', () => {
  test('parses XML photoid response', async () => {
    // We need a real file to pass the fs.existsSync check
    const tmpFile = path.join(os.tmpdir(), 'flickr-test-upload.jpg');
    fs.writeFileSync(tmpFile, Buffer.from([0xff, 0xd8, 0xff, 0xe0])); // minimal JPEG header

    try {
      mockFetch(() =>
        textResponse(`<?xml version="1.0" encoding="utf-8"?>\n<rsp><photoid>12345</photoid></rsp>`)
      );

      const client = new FlickrApiClient(TEST_CONFIG);
      const result = await client.uploadPhoto(tmpFile, { title: 'Test' });

      assert.equal(result.photoid._content, '12345');
      assert.equal(result.stat, 'ok');
    } finally {
      fs.unlinkSync(tmpFile);
    }
  });

  // -------------------------------------------------------------------------
  // e) uploadPhoto handles XML error
  // -------------------------------------------------------------------------
  test('throws on XML error response', async () => {
    const tmpFile = path.join(os.tmpdir(), 'flickr-test-upload-err.jpg');
    fs.writeFileSync(tmpFile, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));

    try {
      mockFetch(() =>
        textResponse(`<?xml version="1.0" encoding="utf-8"?>\n<rsp stat="fail"><err code="5" msg="Filetype not recognized"/></rsp>`)
      );

      const client = new FlickrApiClient(TEST_CONFIG);
      await assert.rejects(
        () => client.uploadPhoto(tmpFile),
        (err: Error) => {
          assert.ok(err.message.includes('5'), 'should include error code');
          assert.ok(err.message.includes('Filetype not recognized'), 'should include error message');
          return true;
        }
      );
    } finally {
      fs.unlinkSync(tmpFile);
    }
  });

  // -------------------------------------------------------------------------
  // f) uploadPhoto throws on missing file
  // -------------------------------------------------------------------------
  test('throws File not found for non-existent path', async () => {
    const client = new FlickrApiClient(TEST_CONFIG);
    await assert.rejects(
      () => client.uploadPhoto('/tmp/flickr-nonexistent-file-xyz.jpg'),
      (err: Error) => {
        assert.ok(err.message.includes('File not found'), `Expected "File not found" but got: ${err.message}`);
        return true;
      }
    );
  });
});

// ---------------------------------------------------------------------------
// g) downloadPhoto saves file to disk
// ---------------------------------------------------------------------------
describe('downloadPhoto', () => {
  test('writes file to destination path', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flickr-dl-'));
    const destPath = path.join(tempDir, 'photo.jpg');

    try {
      const fakeImageBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

      mockFetch(() =>
        new Response(fakeImageBuffer, {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' },
        })
      );

      const client = new FlickrApiClient(TEST_CONFIG);
      const savedPath = await client.downloadPhoto('https://fake.flickr.com/photo.jpg', destPath);

      assert.ok(fs.existsSync(savedPath), 'file should exist at savedPath');
      const written = fs.readFileSync(savedPath);
      assert.deepEqual(written, fakeImageBuffer, 'file contents should match');
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------------------
// h) oauthRequest filters oauth_ params from query string
// ---------------------------------------------------------------------------
describe('oauthRequest', () => {
  test('getRequestToken does not include oauth_callback in query string', async () => {
    let capturedUrl: string | undefined;

    (global as any).fetch = async (url: string) => {
      capturedUrl = url;
      return textResponse('oauth_token=abc&oauth_token_secret=def&oauth_callback_confirmed=true');
    };

    // Use a client without tokens — getRequestToken doesn't require them
    const client = new FlickrApiClient({ apiKey: 'key', apiSecret: 'secret' });
    await client.getRequestToken();

    assert.ok(capturedUrl, 'fetch should have been called');
    const urlStr = capturedUrl!;
    // The oauth_callback value should NOT appear in the query string
    // (it belongs only in the Authorization header)
    const queryPart = urlStr.includes('?') ? urlStr.split('?')[1] : '';
    assert.ok(
      !queryPart.includes('oauth_callback'),
      `oauth_callback should not be in query string but got: ${queryPart}`
    );
  });
});
