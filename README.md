# flickr-mcp

MCP server for managing your personal Flickr photostream. Search, browse, download, upload, and manage photos and albums from Claude Code or any MCP client.

## Setup

### 1. Get Flickr API credentials

1. Go to [Flickr App Garden](https://www.flickr.com/services/apps/create/)
2. Create a new app (non-commercial or commercial)
3. Note your **API Key** and **API Secret**

### 2. Install and authenticate

```bash
# Install
npm install -g flickr-mcp

# Set credentials
export FLICKR_API_KEY="your-api-key"
export FLICKR_API_SECRET="your-api-secret"

# Authenticate (opens browser)
flickr-mcp auth
```

### 3. Add to Claude Code

Add to your `~/.claude.json`:

```json
{
  "mcpServers": {
    "flickr": {
      "type": "stdio",
      "command": "npx",
      "args": ["flickr-mcp", "serve"],
      "env": {
        "FLICKR_API_KEY": "your-api-key",
        "FLICKR_API_SECRET": "your-api-secret"
      }
    }
  }
}
```

## Tools

### Search & Browse

| Tool | Description |
|------|-------------|
| `flickr_search_photos` | Search your photostream by text, tags, or date range |
| `flickr_get_recent` | Get your most recent photos |
| `flickr_get_photo` | Get full metadata for a single photo |
| `flickr_get_photo_urls` | Get all available size URLs for a photo |
| `flickr_download_photo` | Download a photo to a local file path |

### Albums

| Tool | Description |
|------|-------------|
| `flickr_list_albums` | List all your albums |
| `flickr_get_album` | Get photos in a specific album |
| `flickr_create_album` | Create a new album |
| `flickr_add_to_album` | Add a photo to an album |
| `flickr_delete_album` | Delete an album (photos are kept) |

### Photo Management

| Tool | Description |
|------|-------------|
| `flickr_upload` | Upload a local image to Flickr |
| `flickr_update_photo` | Edit title and description |
| `flickr_set_permissions` | Set privacy (public/private/friends/family) |
| `flickr_delete_photo` | Delete a photo (requires confirmation) |
| `flickr_add_tags` | Add tags to a photo |

## Token Storage

OAuth tokens are saved to `~/.flickr-mcp-tokens.json`. These tokens are long-lived and don't expire, but can be revoked from your [Flickr account settings](https://www.flickr.com/services/auth/list.gne).

## License

MIT
