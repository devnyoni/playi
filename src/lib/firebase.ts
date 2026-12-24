import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { FeaturedTrack, SiteConfig, StoredTrack, Track, UserProfile } from '../types';
import { DEFAULT_WHATSAPP_CHANNEL } from './i18n';

export const ADMIN_EMAIL = 'chiefmamba700@gmail.com';

export function isVerifiedAdmin(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return (user.email || '').toLowerCase() === ADMIN_EMAIL;
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connectivity to Firestore on initial app boot.
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string, fallbackPrefix = 'np'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned && ID_PATTERN.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function sanitizeHttpUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, 500);
  if (/^https?:\/\/.+/.test(trimmed)) return trimmed;
  return '';
}

function clampString(value: string, min: number, max: number, fallback: string): string {
  const trimmed = value.replace(/\s+/g, ' ').trim().slice(0, max);
  if (trimmed.length < min) return fallback;
  return trimmed;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function registerWithEmail(
  displayName: string,
  email: string,
  password: string
): Promise<User> {
  const cleanName = clampString(displayName, 1, 80, 'Msikilizaji');
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(credential.user, { displayName: cleanName });
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // Verification mail send error is surfaced calmly in the UI banner.
  }
  return credential.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  if (credential.user.emailVerified) {
    await ensureUserProfile(credential.user);
  }
  return credential.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const uid = sanitizeId(user.uid, 'usr');
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    const displayName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Msikilizaji',
      1,
      80,
      'Msikilizaji'
    );
    const email = clampString(user.email || '', 3, 160, 'user@nyoni-play.app');
    const photoURL = user.photoURL ? sanitizeHttpUrl(user.photoURL) : '';

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else if (snap.data().displayName !== displayName && user.displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeSavedTracks(
  userId: string,
  onData: (tracks: StoredTrack[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `users/${userId}/savedTracks`;
  const q = query(collection(db, path), where('ownerId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: StoredTrack[] = snapshot.docs
        .map((d) => d.data() as StoredTrack)
        .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeDownloadHistory(
  userId: string,
  onData: (tracks: StoredTrack[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `users/${userId}/downloads`;
  const q = query(collection(db, path), where('ownerId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: StoredTrack[] = snapshot.docs
        .map((d) => d.data() as StoredTrack)
        .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function saveTrackToLibrary(user: User, track: Track): Promise<void> {
  if (!user.emailVerified) return;
  await ensureUserProfile(user);
  const trackId = sanitizeId(track.id, 'trk');
  const docPath = `users/${user.uid}/savedTracks/${trackId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'savedTracks', trackId), {
      id: trackId,
      ownerId: user.uid,
      title: clampString(track.title, 1, 180, 'Wimbo'),
      artist: clampString(track.artist, 1, 120, 'Msanii'),
      duration: clampString(track.duration || '—', 1, 20, '—'),
      thumbnail: sanitizeHttpUrl(track.thumbnail || ''),
      query: clampString(track.query || `${track.artist} ${track.title}`, 1, 140, 'music'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeTrackFromLibrary(user: User, trackId: string): Promise<void> {
  const safeId = sanitizeId(trackId, 'trk');
  const docPath = `users/${user.uid}/savedTracks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'savedTracks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function logDownloadHistory(user: User, track: Track): Promise<void> {
  if (!user.emailVerified) return;
  await ensureUserProfile(user);
  const downloadId = sanitizeId(`dl_${track.id}_${Date.now()}`, 'dl');
  const docPath = `users/${user.uid}/downloads/${downloadId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'downloads', downloadId), {
      id: downloadId,
      ownerId: user.uid,
      title: clampString(track.title, 1, 180, 'Wimbo'),
      artist: clampString(track.artist, 1, 120, 'Msanii'),
      duration: clampString(track.duration || '—', 1, 20, '—'),
      thumbnail: sanitizeHttpUrl(track.thumbnail || ''),
      query: clampString(track.query || `${track.artist} ${track.title}`, 1, 140, 'music'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeDownloadHistoryItem(user: User, downloadId: string): Promise<void> {
  const safeId = sanitizeId(downloadId, 'dl');
  const docPath = `users/${user.uid}/downloads/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'downloads', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function clearAllDownloadHistory(user: User): Promise<void> {
  const path = `users/${user.uid}/downloads`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(100));
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSiteConfig(
  onData: (config: SiteConfig) => void
): Unsubscribe {
  const ref = doc(db, 'siteConfig', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as Partial<SiteConfig>;
        onData({
          channelUrl:
            typeof d.channelUrl === 'string' && /^https?:\/\/.+/.test(d.channelUrl)
              ? d.channelUrl
              : DEFAULT_WHATSAPP_CHANNEL,
          announcementSw: typeof d.announcementSw === 'string' ? d.announcementSw : '',
          announcementEn: typeof d.announcementEn === 'string' ? d.announcementEn : '',
          showAnnouncement: Boolean(d.showAnnouncement),
          updatedBy: d.updatedBy,
          updatedAt: d.updatedAt ?? null,
        });
      } else {
        onData({
          channelUrl: DEFAULT_WHATSAPP_CHANNEL,
          announcementSw: '',
          announcementEn: '',
          showAnnouncement: false,
        });
      }
    },
    () => {
      onData({
        channelUrl: DEFAULT_WHATSAPP_CHANNEL,
        announcementSw: '',
        announcementEn: '',
        showAnnouncement: false,
      });
    }
  );
}

export async function saveSiteConfig(
  user: User,
  input: {
    channelUrl: string;
    announcementSw: string;
    announcementEn: string;
    showAnnouncement: boolean;
  }
): Promise<void> {
  const path = 'siteConfig/main';
  const ref = doc(db, 'siteConfig', 'main');
  const cleanChannelUrl = input.channelUrl.trim().slice(0, 300);
  const safeUrl =
    cleanChannelUrl === '' || /^https?:\/\/.+/.test(cleanChannelUrl) ? cleanChannelUrl : '';

  try {
    await setDoc(ref, {
      channelUrl: safeUrl,
      announcementSw: input.announcementSw.trim().slice(0, 240),
      announcementEn: input.announcementEn.trim().slice(0, 240),
      showAnnouncement: Boolean(input.showAnnouncement),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeFeaturedTracks(
  onData: (tracks: FeaturedTrack[]) => void,
  includeInactive = false
): Unsubscribe {
  const path = 'featuredTracks';
  const q = includeInactive
    ? query(collection(db, path), limit(100))
    : query(collection(db, path), where('isActive', '==', true), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as FeaturedTrack)
        .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function addFeaturedTrack(
  user: User,
  input: { title: string; artist: string; genre: string; query: string }
): Promise<void> {
  const trackId = sanitizeId(`ft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, 'ft');
  const path = `featuredTracks/${trackId}`;
  try {
    await setDoc(doc(db, 'featuredTracks', trackId), {
      id: trackId,
      title: clampString(input.title, 1, 180, 'Track'),
      artist: clampString(input.artist, 1, 120, 'Artist'),
      genre: clampString(input.genre, 1, 60, 'Kimataifa'),
      query: clampString(
        input.query || `${input.artist} ${input.title}`,
        1,
        140,
        `${input.artist} ${input.title}`
      ),
      isActive: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFeaturedTrack(trackId: string): Promise<void> {
  const safeId = sanitizeId(trackId, 'ft');
  const path = `featuredTracks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'featuredTracks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
