#!/usr/bin/env node

const command = process.argv[2];

switch (command) {
  case 'auth':
    await import('./auth.js');
    break;
  case 'serve':
    await import('./start-mcp-server.js');
    break;
  default:
    console.error('Usage: flickr-mcp <command>');
    console.error('');
    console.error('Commands:');
    console.error('  auth     Authenticate with Flickr (opens browser)');
    console.error('  serve    Start the MCP server');
    console.error('');
    console.error('Setup:');
    console.error('  1. Set FLICKR_API_KEY and FLICKR_API_SECRET env vars');
    console.error('  2. Run: flickr-mcp auth');
    console.error('  3. Add to ~/.claude.json and use: flickr-mcp serve');
    process.exit(1);
}
