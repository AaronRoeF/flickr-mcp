import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { FlickrMcpServer } from '../src/index.js';
import { FlickrApiClient } from '../src/flickr-api.js';

// Test config with tokens so the server can be constructed with an authenticated client
const TEST_CONFIG = {
  apiKey: 'test-api-key',
  apiSecret: 'test-api-secret',
  accessToken: 'test-access-token',
  accessTokenSecret: 'test-access-token-secret',
};

// Helper: pull a registered request handler off the server's internal map
// (Server extends Protocol which stores handlers in _requestHandlers: Map<method, handler>)
function getHandler(server: FlickrMcpServer, method: string): Function {
  const internal = (server as any).server;
  const handler = internal._requestHandlers.get(method);
  if (!handler) throw new Error(`No handler registered for method: ${method}`);
  return handler;
}

// Helper: call a handler with a mock MCP request envelope
async function callHandler(server: FlickrMcpServer, method: string, params: unknown) {
  const handler = getHandler(server, method);
  return handler({ method, params }, {});
}

// ---------------------------------------------------------------------------
// a) Lists all 15 tools
// ---------------------------------------------------------------------------
describe('ListTools handler', () => {
  test('returns exactly 15 tools with correct names', async () => {
    const server = new FlickrMcpServer(TEST_CONFIG);
    const result = await callHandler(server, 'tools/list', {});

    assert.ok(Array.isArray(result.tools), 'tools should be an array');
    assert.equal(result.tools.length, 15, `Expected 15 tools, got ${result.tools.length}`);

    const expectedNames = [
      'flickr_search_photos',
      'flickr_get_recent',
      'flickr_get_photo',
      'flickr_get_photo_urls',
      'flickr_download_photo',
      'flickr_list_albums',
      'flickr_get_album',
      'flickr_create_album',
      'flickr_add_to_album',
      'flickr_delete_album',
      'flickr_upload',
      'flickr_update_photo',
      'flickr_set_permissions',
      'flickr_delete_photo',
      'flickr_add_tags',
    ];

    const actualNames = result.tools.map((t: { name: string }) => t.name);
    for (const name of expectedNames) {
      assert.ok(actualNames.includes(name), `Missing tool: ${name}`);
    }
  });
});

// ---------------------------------------------------------------------------
// b) Delete photo requires confirm
// ---------------------------------------------------------------------------
describe('flickr_delete_photo', () => {
  test('returns warning text (not isError) when confirm=false', async () => {
    const server = new FlickrMcpServer(TEST_CONFIG);
    const result = await callHandler(server, 'tools/call', {
      name: 'flickr_delete_photo',
      arguments: { photo_id: '123', confirm: false },
    });

    assert.ok(!result.isError, 'should not be an error response');
    const text = result.content?.[0]?.text ?? '';
    assert.ok(
      text.toLowerCase().includes('confirm'),
      `Expected confirmation warning, got: ${text}`
    );
  });

  // -------------------------------------------------------------------------
  // c) Delete photo proceeds with confirm=true — verifies it calls through
  // -------------------------------------------------------------------------
  test('calls deletePhoto on the API client when confirm=true', async () => {
    let deleteCalled = false;
    let deletedPhotoId: string | undefined;

    // Mock global.fetch so the deletePhoto API call doesn't hit real Flickr
    const origFetch = global.fetch;
    (global as any).fetch = async () =>
      new Response(JSON.stringify({ stat: 'ok' }), {
        headers: { 'Content-Type': 'application/json' },
      });

    try {
      const server = new FlickrMcpServer(TEST_CONFIG);

      // Patch the internal flickr client's deletePhoto method
      const flickrClient: FlickrApiClient = (server as any).flickr;
      const orig = flickrClient.deletePhoto.bind(flickrClient);
      flickrClient.deletePhoto = async (photoId: string) => {
        deleteCalled = true;
        deletedPhotoId = photoId;
        return orig(photoId);
      };

      const result = await callHandler(server, 'tools/call', {
        name: 'flickr_delete_photo',
        arguments: { photo_id: '999', confirm: true },
      });

      assert.ok(deleteCalled, 'deletePhoto should have been called');
      assert.equal(deletedPhotoId, '999', 'deletePhoto should be called with the correct photo ID');
      assert.ok(!result.isError, 'should not be an error response');
    } finally {
      global.fetch = origFetch;
    }
  });
});

// ---------------------------------------------------------------------------
// d) Delete album requires confirm
// ---------------------------------------------------------------------------
describe('flickr_delete_album', () => {
  test('returns warning text (not isError) when confirm=false', async () => {
    const server = new FlickrMcpServer(TEST_CONFIG);
    const result = await callHandler(server, 'tools/call', {
      name: 'flickr_delete_album',
      arguments: { album_id: '456', confirm: false },
    });

    assert.ok(!result.isError, 'should not be an error response');
    const text = result.content?.[0]?.text ?? '';
    assert.ok(
      text.toLowerCase().includes('confirm'),
      `Expected confirmation warning, got: ${text}`
    );
  });
});

// ---------------------------------------------------------------------------
// e) Unknown tool returns error
// ---------------------------------------------------------------------------
describe('unknown tool', () => {
  test('returns isError=true when tool name is not recognized', async () => {
    const server = new FlickrMcpServer(TEST_CONFIG);
    const result = await callHandler(server, 'tools/call', {
      name: 'flickr_nonexistent',
      arguments: {},
    });

    assert.ok(result.isError, 'should be an error response');
    const text = result.content?.[0]?.text ?? '';
    assert.ok(
      text.includes('flickr_nonexistent'),
      `Expected error to mention tool name, got: ${text}`
    );
  });
});

// ---------------------------------------------------------------------------
// f) Error handling wraps exceptions into isError responses
// ---------------------------------------------------------------------------
describe('error handling', () => {
  let origFetch: typeof global.fetch;

  beforeEach(() => { origFetch = global.fetch; });
  afterEach(() => { global.fetch = origFetch; });

  test('wraps thrown exceptions with isError=true', async () => {
    const server = new FlickrMcpServer(TEST_CONFIG);

    // Make the API call throw
    const flickrClient: FlickrApiClient = (server as any).flickr;
    flickrClient.getPhotoInfo = async () => {
      throw new Error('Simulated API failure');
    };

    const result = await callHandler(server, 'tools/call', {
      name: 'flickr_get_photo',
      arguments: { photo_id: '42' },
    });

    assert.ok(result.isError, 'should be an error response');
    const text = result.content?.[0]?.text ?? '';
    assert.ok(
      text.includes('Simulated API failure'),
      `Expected error text to contain exception message, got: ${text}`
    );
  });
});

// ---------------------------------------------------------------------------
// Smoke test: server instantiates without errors
// ---------------------------------------------------------------------------
describe('server instantiation', () => {
  test('FlickrMcpServer can be instantiated with valid config', () => {
    assert.doesNotThrow(() => new FlickrMcpServer(TEST_CONFIG));
  });

  test('FlickrMcpServer can be instantiated without tokens (unauthenticated)', () => {
    assert.doesNotThrow(() =>
      new FlickrMcpServer({ apiKey: 'key', apiSecret: 'secret' })
    );
  });
});
