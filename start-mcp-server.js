#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import os from 'os';
import { FlickrApiClient } from './dist/flickr-api.js';
import { FlickrMcpServer } from './dist/index.js';

const TOKEN_PATH = path.join(os.homedir(), '.flickr-mcp-tokens.json');

async function main() {
  const apiKey = process.env.FLICKR_API_KEY;
  const apiSecret = process.env.FLICKR_API_SECRET;

  if (!apiKey || !apiSecret) {
    console.error('Error: FLICKR_API_KEY and FLICKR_API_SECRET must be set.');
    console.error('Set them in your environment or in ~/.claude.json env block.');
    process.exit(1);
  }

  // Load tokens
  if (!fs.existsSync(TOKEN_PATH)) {
    console.error(`No tokens found at ${TOKEN_PATH}`);
    console.error('Run `npx flickr-mcp auth` to authenticate first.');
    process.exit(1);
  }

  let tokens;
  try {
    tokens = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf-8'));
  } catch (error) {
    console.error(`Failed to read tokens: ${error.message}`);
    console.error('Run `npx flickr-mcp auth` to re-authenticate.');
    process.exit(1);
  }

  if (!tokens.accessToken || !tokens.accessTokenSecret) {
    console.error('Invalid token file. Run `npx flickr-mcp auth` to re-authenticate.');
    process.exit(1);
  }

  // Validate tokens with a test call
  const testClient = new FlickrApiClient({
    apiKey,
    apiSecret,
    accessToken: tokens.accessToken,
    accessTokenSecret: tokens.accessTokenSecret,
  });

  try {
    const loginResult = await testClient.testLogin();
    console.error(`Authenticated as: ${loginResult.user.username._content} (${loginResult.user.id})`);
  } catch (error) {
    console.error(`Token validation failed: ${error.message}`);
    console.error('Run `npx flickr-mcp auth` to re-authenticate.');
    process.exit(1);
  }

  // Start MCP server
  const server = new FlickrMcpServer({
    apiKey,
    apiSecret,
    accessToken: tokens.accessToken,
    accessTokenSecret: tokens.accessTokenSecret,
  });

  await server.run();
}

main().catch((error) => {
  console.error(`Fatal error: ${error.message}`);
  process.exit(1);
});

process.on('SIGINT', () => {
  console.error('Shutting down Flickr MCP server...');
  process.exit(0);
});
