import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { FlickrApiClient } from './flickr-api.js';
import { FlickrApiConfig } from './types.js';

export class FlickrMcpServer {
  private server: Server;
  private flickr: FlickrApiClient;

  constructor(config: FlickrApiConfig) {
    this.flickr = new FlickrApiClient(config);
    this.server = new Server(
      { name: 'flickr-mcp', version: '0.1.0' },
      { capabilities: { tools: {} } }
    );
    this.setupToolHandlers();
  }

  private setupToolHandlers(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        // --- Search & Browse ---
        {
          name: 'flickr_search_photos',
          description: 'Search your Flickr photostream by text, tags, or date range.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              text: { type: 'string', description: 'Text to search in title, description, tags' },
              tags: { type: 'string', description: 'Comma-separated tags to filter by' },
              min_taken_date: { type: 'string', description: 'Minimum date taken (YYYY-MM-DD)' },
              max_taken_date: { type: 'string', description: 'Maximum date taken (YYYY-MM-DD)' },
              per_page: { type: 'number', description: 'Results per page (default 20, max 500)' },
              page: { type: 'number', description: 'Page number (default 1)' },
            },
          },
        },
        {
          name: 'flickr_get_recent',
          description: 'Get your most recent Flickr photos.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              count: { type: 'number', description: 'Number of photos to return (default 20)' },
              page: { type: 'number', description: 'Page number (default 1)' },
            },
          },
        },
        {
          name: 'flickr_get_photo',
          description: 'Get full metadata for a single photo: title, description, tags, dates, views, URLs.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_id: { type: 'string', description: 'The photo ID' },
            },
            required: ['photo_id'],
          },
        },
        {
          name: 'flickr_get_photo_urls',
          description: 'Get all available size URLs for a photo (square, thumb, small, medium, large, original).',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_id: { type: 'string', description: 'The photo ID' },
            },
            required: ['photo_id'],
          },
        },
        {
          name: 'flickr_download_photo',
          description: 'Download a photo to a local file path. Use flickr_get_photo_urls first to get the URL.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_url: { type: 'string', description: 'The photo URL to download (from flickr_get_photo_urls)' },
              dest_path: { type: 'string', description: 'Local file path to save the photo to' },
            },
            required: ['photo_url', 'dest_path'],
          },
        },
        // --- Albums ---
        {
          name: 'flickr_list_albums',
          description: 'List all your Flickr albums/photosets.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              page: { type: 'number', description: 'Page number (default 1)' },
              per_page: { type: 'number', description: 'Albums per page (default 20)' },
            },
          },
        },
        {
          name: 'flickr_get_album',
          description: 'Get photos in a specific album.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              album_id: { type: 'string', description: 'The album/photoset ID' },
              page: { type: 'number', description: 'Page number (default 1)' },
              per_page: { type: 'number', description: 'Photos per page (default 20)' },
            },
            required: ['album_id'],
          },
        },
        {
          name: 'flickr_create_album',
          description: 'Create a new album. Requires at least one existing photo as the primary photo.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              title: { type: 'string', description: 'Album title' },
              primary_photo_id: { type: 'string', description: 'Photo ID to use as the album cover' },
              description: { type: 'string', description: 'Album description (optional)' },
            },
            required: ['title', 'primary_photo_id'],
          },
        },
        {
          name: 'flickr_add_to_album',
          description: 'Add a photo to an existing album.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              album_id: { type: 'string', description: 'The album/photoset ID' },
              photo_id: { type: 'string', description: 'The photo ID to add' },
            },
            required: ['album_id', 'photo_id'],
          },
        },
        {
          name: 'flickr_delete_album',
          description: 'Delete an album. Photos in the album are NOT deleted, only the album grouping.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              album_id: { type: 'string', description: 'The album/photoset ID to delete' },
              confirm: { type: 'boolean', description: 'Must be true to confirm deletion' },
            },
            required: ['album_id', 'confirm'],
          },
        },
        // --- Photo Management ---
        {
          name: 'flickr_upload',
          description: 'Upload a local image file to Flickr.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              file_path: { type: 'string', description: 'Local path to the image file' },
              title: { type: 'string', description: 'Photo title (optional)' },
              description: { type: 'string', description: 'Photo description (optional)' },
              tags: { type: 'string', description: 'Space-separated tags. Use quotes for multi-word tags (optional)' },
              is_public: { type: 'number', description: '1 = public, 0 = private (default 0)' },
              is_friend: { type: 'number', description: '1 = visible to friends (default 0)' },
              is_family: { type: 'number', description: '1 = visible to family (default 0)' },
            },
            required: ['file_path'],
          },
        },
        {
          name: 'flickr_update_photo',
          description: 'Edit the title and/or description of a photo.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_id: { type: 'string', description: 'The photo ID' },
              title: { type: 'string', description: 'New title (optional)' },
              description: { type: 'string', description: 'New description (optional)' },
            },
            required: ['photo_id'],
          },
        },
        {
          name: 'flickr_set_permissions',
          description: 'Set privacy permissions on a photo.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_id: { type: 'string', description: 'The photo ID' },
              is_public: { type: 'number', description: '1 = public, 0 = private' },
              is_friend: { type: 'number', description: '1 = visible to friends' },
              is_family: { type: 'number', description: '1 = visible to family' },
            },
            required: ['photo_id', 'is_public', 'is_friend', 'is_family'],
          },
        },
        {
          name: 'flickr_delete_photo',
          description: 'Permanently delete a photo. Requires confirm=true.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_id: { type: 'string', description: 'The photo ID to delete' },
              confirm: { type: 'boolean', description: 'Must be true to confirm deletion' },
            },
            required: ['photo_id', 'confirm'],
          },
        },
        {
          name: 'flickr_add_tags',
          description: 'Add tags to a photo. Space-separated, use quotes for multi-word tags.',
          inputSchema: {
            type: 'object' as const,
            properties: {
              photo_id: { type: 'string', description: 'The photo ID' },
              tags: { type: 'string', description: 'Tags to add (space-separated, quotes for multi-word)' },
            },
            required: ['photo_id', 'tags'],
          },
        },
      ],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      try {
        switch (name) {
          case 'flickr_search_photos': {
            const result = await this.flickr.searchPhotos({
              text: args?.text as string,
              tags: args?.tags as string,
              min_taken_date: args?.min_taken_date as string,
              max_taken_date: args?.max_taken_date as string,
              per_page: args?.per_page as number,
              page: args?.page as number,
            });
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_get_recent': {
            const result = await this.flickr.getRecentPhotos(
              args?.count as number,
              args?.page as number
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_get_photo': {
            const result = await this.flickr.getPhotoInfo(args?.photo_id as string);
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_get_photo_urls': {
            const result = await this.flickr.getPhotoSizes(args?.photo_id as string);
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_download_photo': {
            const savedPath = await this.flickr.downloadPhoto(
              args?.photo_url as string,
              args?.dest_path as string
            );
            return { content: [{ type: 'text', text: JSON.stringify({ saved_to: savedPath }) }] };
          }

          case 'flickr_list_albums': {
            const result = await this.flickr.listAlbums(
              args?.page as number,
              args?.per_page as number
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_get_album': {
            const result = await this.flickr.getAlbumPhotos(
              args?.album_id as string,
              args?.page as number,
              args?.per_page as number
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_create_album': {
            const result = await this.flickr.createAlbum(
              args?.title as string,
              args?.primary_photo_id as string,
              args?.description as string
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_add_to_album': {
            const result = await this.flickr.addToAlbum(
              args?.album_id as string,
              args?.photo_id as string
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_delete_album': {
            if (!args?.confirm) {
              return {
                content: [{
                  type: 'text',
                  text: 'Album deletion requires confirm=true. Photos will NOT be deleted, only the album grouping.',
                }],
              };
            }
            const result = await this.flickr.deleteAlbum(args?.album_id as string);
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_upload': {
            const result = await this.flickr.uploadPhoto(
              args?.file_path as string,
              {
                title: args?.title as string,
                description: args?.description as string,
                tags: args?.tags as string,
                is_public: args?.is_public as number,
                is_friend: args?.is_friend as number,
                is_family: args?.is_family as number,
              }
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_update_photo': {
            const result = await this.flickr.updatePhoto(
              args?.photo_id as string,
              args?.title as string,
              args?.description as string
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_set_permissions': {
            const result = await this.flickr.setPermissions(
              args?.photo_id as string,
              args?.is_public as number,
              args?.is_friend as number,
              args?.is_family as number
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_delete_photo': {
            if (!args?.confirm) {
              return {
                content: [{
                  type: 'text',
                  text: 'Photo deletion is permanent and requires confirm=true. This cannot be undone.',
                }],
              };
            }
            const result = await this.flickr.deletePhoto(args?.photo_id as string);
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          case 'flickr_add_tags': {
            const result = await this.flickr.addTags(
              args?.photo_id as string,
              args?.tags as string
            );
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
          }

          default:
            return {
              content: [{ type: 'text', text: `Unknown tool: ${name}` }],
              isError: true,
            };
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: 'text', text: `Error: ${message}` }],
          isError: true,
        };
      }
    });
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Flickr MCP Server started');
  }
}
