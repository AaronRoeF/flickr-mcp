import crypto from 'crypto';
import OAuth from 'oauth-1.0a';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import {
  FlickrApiConfig,
  FlickrPhotoInfo,
  FlickrSizesResponse,
  FlickrSearchResponse,
  FlickrAlbumListResponse,
  FlickrAlbumPhotosResponse,
  FlickrUploadResponse,
  FlickrTestLoginResponse,
  FlickrErrorResponse,
} from './types.js';

const REST_URL = 'https://api.flickr.com/services/rest/';
const UPLOAD_URL = 'https://up.flickr.com/services/upload/';

export class FlickrApiClient {
  private oauth: OAuth;
  private token: OAuth.Token | null = null;
  private config: FlickrApiConfig;

  constructor(config: FlickrApiConfig) {
    this.config = config;
    this.oauth = new OAuth({
      consumer: {
        key: config.apiKey,
        secret: config.apiSecret,
      },
      signature_method: 'HMAC-SHA1',
      hash_function(baseString, key) {
        return crypto
          .createHmac('sha1', key)
          .update(baseString)
          .digest('base64');
      },
    });

    if (config.accessToken && config.accessTokenSecret) {
      this.token = {
        key: config.accessToken,
        secret: config.accessTokenSecret,
      };
    }
  }

  setTokens(accessToken: string, accessTokenSecret: string): void {
    this.token = { key: accessToken, secret: accessTokenSecret };
  }

  // --- OAuth 1.0a helpers ---

  getRequestToken(): Promise<{ oauthToken: string; oauthTokenSecret: string }> {
    return this.oauthRequest(
      'https://www.flickr.com/services/oauth/request_token',
      { oauth_callback: 'http://localhost:3000/callback' }
    ).then((body) => {
      const params = new URLSearchParams(body);
      return {
        oauthToken: params.get('oauth_token')!,
        oauthTokenSecret: params.get('oauth_token_secret')!,
      };
    });
  }

  getAuthorizationUrl(oauthToken: string): string {
    return `https://www.flickr.com/services/oauth/authorize?oauth_token=${oauthToken}&perms=delete`;
  }

  async getAccessToken(
    oauthToken: string,
    oauthTokenSecret: string,
    oauthVerifier: string
  ): Promise<{ accessToken: string; accessTokenSecret: string; userId: string; username: string }> {
    const tempToken: OAuth.Token = { key: oauthToken, secret: oauthTokenSecret };
    const body = await this.oauthRequest(
      'https://www.flickr.com/services/oauth/access_token',
      { oauth_verifier: oauthVerifier },
      tempToken
    );
    const params = new URLSearchParams(body);
    const accessToken = params.get('oauth_token')!;
    const accessTokenSecret = params.get('oauth_token_secret')!;
    this.setTokens(accessToken, accessTokenSecret);
    return {
      accessToken,
      accessTokenSecret,
      userId: params.get('user_nsid')!,
      username: decodeURIComponent(params.get('username')!),
    };
  }

  private async oauthRequest(
    url: string,
    extraParams: Record<string, string> = {},
    token?: OAuth.Token
  ): Promise<string> {
    const requestData = { url, method: 'GET', data: extraParams };
    const headers = this.oauth.toHeader(
      this.oauth.authorize(requestData, token || undefined)
    );
    // Only add non-oauth params to query string — oauth_* params go in the header only
    const queryParams: Record<string, string> = {};
    for (const [key, value] of Object.entries(extraParams)) {
      if (!key.startsWith('oauth_')) {
        queryParams[key] = value;
      }
    }
    const queryString = new URLSearchParams(queryParams).toString();
    const fullUrl = queryString ? `${url}?${queryString}` : url;
    const response = await fetch(fullUrl, {
      headers: headers as unknown as HeadersInit,
    });
    if (!response.ok) {
      throw new Error(`OAuth request failed: ${response.status} ${await response.text()}`);
    }
    return response.text();
  }

  // --- Flickr REST API calls ---

  private async callApi(method: string, params: Record<string, string> = {}): Promise<any> {
    if (!this.token) {
      throw new Error('Not authenticated. Run `npx flickr-mcp auth` first.');
    }
    const allParams: Record<string, string> = {
      method,
      format: 'json',
      nojsoncallback: '1',
      api_key: this.config.apiKey,
      ...params,
    };
    const requestData = {
      url: REST_URL,
      method: 'GET',
      data: allParams,
    };
    const headers = this.oauth.toHeader(
      this.oauth.authorize(requestData, this.token)
    );
    const queryString = new URLSearchParams(allParams).toString();
    const response = await fetch(`${REST_URL}?${queryString}`, {
      headers: headers as unknown as HeadersInit,
    });
    const json = await response.json();
    if (json.stat === 'fail') {
      const err = json as FlickrErrorResponse;
      throw new Error(`Flickr API error ${err.code}: ${err.message}`);
    }
    return json;
  }

  // --- Test ---

  async testLogin(): Promise<FlickrTestLoginResponse> {
    return this.callApi('flickr.test.login');
  }

  // --- Search & Browse ---

  async searchPhotos(params: {
    text?: string;
    tags?: string;
    min_taken_date?: string;
    max_taken_date?: string;
    per_page?: number;
    page?: number;
  }): Promise<FlickrSearchResponse> {
    const apiParams: Record<string, string> = { user_id: 'me' };
    if (params.text) apiParams.text = params.text;
    if (params.tags) apiParams.tags = params.tags;
    if (params.min_taken_date) apiParams.min_taken_date = params.min_taken_date;
    if (params.max_taken_date) apiParams.max_taken_date = params.max_taken_date;
    apiParams.per_page = String(params.per_page || 20);
    apiParams.page = String(params.page || 1);
    apiParams.extras = 'url_sq,url_t,url_s,url_m,url_l,url_o,date_taken,tags,description';
    return this.callApi('flickr.photos.search', apiParams);
  }

  async getRecentPhotos(count: number = 20, page: number = 1): Promise<FlickrSearchResponse> {
    return this.callApi('flickr.people.getPhotos', {
      user_id: 'me',
      per_page: String(count),
      page: String(page),
      extras: 'url_sq,url_t,url_s,url_m,url_l,url_o,date_taken,tags,description',
    });
  }

  async getPhotoInfo(photoId: string): Promise<FlickrPhotoInfo> {
    return this.callApi('flickr.photos.getInfo', { photo_id: photoId });
  }

  async getPhotoSizes(photoId: string): Promise<FlickrSizesResponse> {
    return this.callApi('flickr.photos.getSizes', { photo_id: photoId });
  }

  async downloadPhoto(photoUrl: string, destPath: string): Promise<string> {
    const response = await fetch(photoUrl);
    if (!response.ok) {
      throw new Error(`Failed to download photo: ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const resolvedPath = path.resolve(destPath);
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    fs.writeFileSync(resolvedPath, buffer);
    return resolvedPath;
  }

  // --- Albums ---

  async listAlbums(page: number = 1, perPage: number = 20): Promise<FlickrAlbumListResponse> {
    return this.callApi('flickr.photosets.getList', {
      user_id: 'me',
      page: String(page),
      per_page: String(perPage),
    });
  }

  async getAlbumPhotos(albumId: string, page: number = 1, perPage: number = 20): Promise<FlickrAlbumPhotosResponse> {
    return this.callApi('flickr.photosets.getPhotos', {
      photoset_id: albumId,
      page: String(page),
      per_page: String(perPage),
      extras: 'url_sq,url_t,url_s,url_m,url_l,url_o,date_taken,tags,description',
    });
  }

  async createAlbum(title: string, primaryPhotoId: string, description?: string): Promise<any> {
    const params: Record<string, string> = {
      title,
      primary_photo_id: primaryPhotoId,
    };
    if (description) params.description = description;
    return this.callApi('flickr.photosets.create', params);
  }

  async addToAlbum(albumId: string, photoId: string): Promise<any> {
    return this.callApi('flickr.photosets.addPhoto', {
      photoset_id: albumId,
      photo_id: photoId,
    });
  }

  async deleteAlbum(albumId: string): Promise<any> {
    return this.callApi('flickr.photosets.delete', {
      photoset_id: albumId,
    });
  }

  // --- Photo Management ---

  async uploadPhoto(filePath: string, params: {
    title?: string;
    description?: string;
    tags?: string;
    is_public?: number;
    is_friend?: number;
    is_family?: number;
  } = {}): Promise<FlickrUploadResponse> {
    if (!this.token) {
      throw new Error('Not authenticated. Run `npx flickr-mcp auth` first.');
    }
    const resolvedPath = path.resolve(filePath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`File not found: ${resolvedPath}`);
    }

    const uploadParams: Record<string, string> = {};
    if (params.title) uploadParams.title = params.title;
    if (params.description) uploadParams.description = params.description;
    if (params.tags) uploadParams.tags = params.tags;
    if (params.is_public !== undefined) uploadParams.is_public = String(params.is_public);
    if (params.is_friend !== undefined) uploadParams.is_friend = String(params.is_friend);
    if (params.is_family !== undefined) uploadParams.is_family = String(params.is_family);

    const requestData = {
      url: UPLOAD_URL,
      method: 'POST',
      data: uploadParams,
    };
    const oauthHeader = this.oauth.toHeader(
      this.oauth.authorize(requestData, this.token)
    );

    const form = new FormData();
    for (const [key, value] of Object.entries(uploadParams)) {
      form.append(key, value);
    }
    form.append('photo', fs.createReadStream(resolvedPath));

    const response = await fetch(UPLOAD_URL, {
      method: 'POST',
      headers: {
        ...oauthHeader as unknown as Record<string, string>,
        ...form.getHeaders(),
      },
      body: form as unknown as BodyInit,
    });

    const text = await response.text();
    const photoIdMatch = text.match(/<photoid>(\d+)<\/photoid>/);
    if (!photoIdMatch) {
      const errMatch = text.match(/<err code="(\d+)" msg="([^"]+)"/);
      if (errMatch) {
        throw new Error(`Upload failed (${errMatch[1]}): ${errMatch[2]}`);
      }
      throw new Error(`Upload failed: unexpected response: ${text}`);
    }
    return {
      photoid: { _content: photoIdMatch[1] },
      stat: 'ok',
    };
  }

  async updatePhoto(photoId: string, title?: string, description?: string): Promise<any> {
    const params: Record<string, string> = { photo_id: photoId };
    if (title !== undefined) params.title = title;
    if (description !== undefined) params.description = description;
    return this.callApi('flickr.photos.setMeta', params);
  }

  async setPermissions(photoId: string, isPublic: number, isFriend: number, isFamily: number): Promise<any> {
    return this.callApi('flickr.photos.setPerms', {
      photo_id: photoId,
      is_public: String(isPublic),
      is_friend: String(isFriend),
      is_family: String(isFamily),
      perm_comment: '3',
      perm_addmeta: '2',
    });
  }

  async deletePhoto(photoId: string): Promise<any> {
    return this.callApi('flickr.photos.delete', {
      photo_id: photoId,
    });
  }

  async addTags(photoId: string, tags: string): Promise<any> {
    return this.callApi('flickr.photos.addTags', {
      photo_id: photoId,
      tags,
    });
  }
}
