// Flickr API response types

export interface FlickrPhoto {
  id: string;
  owner: string;
  secret: string;
  server: string;
  farm: number;
  title: string;
  ispublic: number;
  isfriend: number;
  isfamily: number;
  description?: { _content: string };
  dates?: {
    posted: string;
    taken: string;
    takengranularity: number;
    lastupdate: string;
  };
  tags?: {
    tag: FlickrTag[];
  };
  views?: string;
  media?: string;
  url_sq?: string;
  url_t?: string;
  url_s?: string;
  url_m?: string;
  url_l?: string;
  url_o?: string;
}

export interface FlickrTag {
  id: string;
  author: string;
  raw: string;
  _content: string;
  machine_tag: number;
}

export interface FlickrPhotoInfo {
  photo: FlickrPhoto & {
    owner: {
      nsid: string;
      username: string;
      realname: string;
    };
    title: { _content: string };
    description: { _content: string };
    dates: {
      posted: string;
      taken: string;
      takengranularity: number;
      lastupdate: string;
    };
    tags: {
      tag: FlickrTag[];
    };
    urls: {
      url: Array<{ type: string; _content: string }>;
    };
    views: string;
    media: string;
  };
  stat: string;
}

export interface FlickrPhotoSize {
  label: string;
  width: number;
  height: number;
  source: string;
  url: string;
  media: string;
}

export interface FlickrSizesResponse {
  sizes: {
    size: FlickrPhotoSize[];
  };
  stat: string;
}

export interface FlickrSearchResponse {
  photos: {
    page: number;
    pages: number;
    perpage: number;
    total: number;
    photo: FlickrPhoto[];
  };
  stat: string;
}

export interface FlickrAlbum {
  id: string;
  primary: string;
  secret: string;
  server: string;
  farm: number;
  photos: number;
  videos: number;
  title: { _content: string };
  description: { _content: string };
  date_create: string;
  date_update: string;
}

export interface FlickrAlbumListResponse {
  photosets: {
    photoset: FlickrAlbum[];
    page: number;
    pages: number;
    total: number;
  };
  stat: string;
}

export interface FlickrAlbumPhotosResponse {
  photoset: {
    id: string;
    primary: string;
    owner: string;
    photo: FlickrPhoto[];
    page: number;
    pages: number;
    total: number;
    title: string;
  };
  stat: string;
}

export interface FlickrUploadResponse {
  photoid: { _content: string };
  stat: string;
}

export interface FlickrTestLoginResponse {
  user: {
    id: string;
    username: { _content: string };
  };
  stat: string;
}

export interface FlickrErrorResponse {
  stat: 'fail';
  code: number;
  message: string;
}

export interface FlickrApiConfig {
  apiKey: string;
  apiSecret: string;
  accessToken?: string;
  accessTokenSecret?: string;
}

export interface FlickrTokens {
  accessToken: string;
  accessTokenSecret: string;
  userId: string;
  username: string;
  savedAt: string;
}
