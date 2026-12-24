export type Language = 'sw' | 'en';

export interface Track {
  id: string;
  title: string;
  artist: string;
  duration: string;
  thumbnail: string;
  query: string;
  token?: string;
  audioAvailable?: boolean;
  embedId?: string | null;
}

export interface StoredTrack extends Track {
  ownerId: string;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface SiteConfig {
  channelUrl: string;
  announcementSw: string;
  announcementEn: string;
  showAnnouncement: boolean;
  updatedBy?: string;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface FeaturedTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  query: string;
  isActive: boolean;
  createdBy?: string;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export type AppView = 'discover' | 'library' | 'history' | 'admin';

export interface GenreCollection {
  id: string;
  title: string;
  subtitle: string;
  subtitleEn: string;
  image: string;
  tracks: { title: string; artist: string; query: string }[];
}
