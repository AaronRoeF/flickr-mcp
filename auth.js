#!/usr/bin/env node

import express from 'express';
import open from 'open';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { FlickrApiClient } from './dist/flickr-api.js';

const TOKEN_PATH = path.join(os.homedir(), '.flickr-mcp-tokens.json');

const apiKey = process.env.FLICKR_API_KEY;
const apiSecret = process.env.FLICKR_API_SECRET;

if (!apiKey || !apiSecret) {
  console.error('Error: FLICKR_API_KEY and FLICKR_API_SECRET must be set.');
  console.error('Set them in your environment or .env file.');
  process.exit(1);
}

const flickr = new FlickrApiClient({ apiKey, apiSecret });
let requestTokenSecret = '';

const app = express();

app.get('/', async (req, res) => {
  try {
    const { oauthToken, oauthTokenSecret } = await flickr.getRequestToken();
    requestTokenSecret = oauthTokenSecret;
    const authUrl = flickr.getAuthorizationUrl(oauthToken);
    res.redirect(authUrl);
  } catch (error) {
    res.status(500).send(`Failed to get request token: ${error.message}`);
  }
});

app.get('/callback', async (req, res) => {
  const { oauth_token, oauth_verifier } = req.query;

  if (!oauth_token || !oauth_verifier) {
    res.status(400).send('Missing oauth_token or oauth_verifier');
    return;
  }

  try {
    const result = await flickr.getAccessToken(
      oauth_token,
      requestTokenSecret,
      oauth_verifier
    );

    const tokens = {
      accessToken: result.accessToken,
      accessTokenSecret: result.accessTokenSecret,
      userId: result.userId,
      username: result.username,
      savedAt: new Date().toISOString(),
    };

    fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
    console.error(`Tokens saved to ${TOKEN_PATH}`);
    console.error(`Authenticated as: ${result.username} (${result.userId})`);

    res.send(`
      <html>
        <body style="font-family: sans-serif; max-width: 600px; margin: 50px auto;">
          <h1>Flickr MCP Authenticated</h1>
          <p><strong>User:</strong> ${result.username}</p>
          <p><strong>Tokens saved to:</strong> <code>${TOKEN_PATH}</code></p>
          <p>You can close this window. The server will shut down in 5 seconds.</p>
        </body>
      </html>
    `);

    setTimeout(() => process.exit(0), 5000);
  } catch (error) {
    res.status(500).send(`Authentication failed: ${error.message}`);
  }
});

const server = app.listen(3000, () => {
  console.error('Auth server running on http://localhost:3000');
  console.error('Opening browser for Flickr authorization...');
  open('http://localhost:3000');
});
