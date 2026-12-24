import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Search,
  Play,
  Pause,
  Download,
  Heart,
  Home,
  Library,
  History,
  Menu,
  X,
  LogOut,
  Trash2,
  Loader2,
  Music,
  UserCircle2,
  MailCheck,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  MessageCircle,
  Globe,
  ExternalLink,
  Megaphone,
} from 'lucide-react';
import {
  auth,
  clearAllDownloadHistory,
  ensureUserProfile,
  isVerifiedAdmin,
  logDownloadHistory,
  logoutUser,
  removeDownloadHistoryItem,
  removeTrackFromLibrary,
  resendVerificationEmail,
  saveTrackToLibrary,
  subscribeDownloadHistory,
  subscribeFeaturedTracks,
  subscribeSavedTracks,
  subscribeSiteConfig,
} from './lib/firebase';
import { DEFAULT_WHATSAPP_CHANNEL, getInitialLanguage, TRANSLATIONS } from './lib/i18n';
import { GENRE_COLLECTIONS, HERO_BANNER_IMAGE, QUICK_PICKS } from './data/catalog';
import { Artwork } from './components/Artwork';
import { AuthModal } from './components/AuthModal';
import { AdminPanel } from './components/AdminPanel';
import { PlayerBar } from './components/PlayerBar';
import type { AppView, FeaturedTrack, Language, SiteConfig, StoredTrack, Track } from './types';

interface ToastState {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface SearchApiResponse {
  success: boolean;
  provider?: string;
  track?: Track;
  error?: string;
}

export default function App() {
  const [view, setView] = useState<AppView>('discover');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const t = TRANSLATIONS[lang];

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');
  const [resendingEmail, setResendingEmail] = useState(false);
  const [refreshingUser, setRefreshingUser] = useState(false);

  // Public site configuration & featured tracks
  const [siteConfig, setSiteConfig] = useState<SiteConfig>({
    channelUrl: DEFAULT_WHATSAPP_CHANNEL,
    announcementSw: '',
    announcementEn: '',
    showAnnouncement: false,
  });
  const [customFeatured, setCustomFeatured] = useState<FeaturedTrack[]>([]);

  // Firestore user collections
  const [savedTracks, setSavedTracks] = useState<StoredTrack[]>([]);
  const [downloadHistory, setDownloadHistory] = useState<StoredTrack[]>([]);
  const [libraryFilter, setLibraryFilter] = useState('');

  // Search & discovery state
  const [searchInput, setSearchInput] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [foundTrack, setFoundTrack] = useState<Track | null>(null);
  const [selectedGenreId, setSelectedGenreId] = useState<string | null>(null);
  const [activeRowQuery, setActiveRowQuery] = useState<string | null>(null);

  // Player & downloads
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isAdmin = useMemo(() => isVerifiedAdmin(user), [user]);
  const channelUrl = siteConfig.channelUrl || DEFAULT_WHATSAPP_CHANNEL;
  const activeAnnouncement =
    siteConfig.showAnnouncement &&
    ((lang === 'sw' ? siteConfig.announcementSw : siteConfig.announcementEn) ||
      siteConfig.announcementSw ||
      siteConfig.announcementEn);

  const handleLanguageChange = (next: Language) => {
    setLang(next);
    try {
      window.localStorage.setItem('nyoni_lang', next);
    } catch {
      // Ignore storage errors
    }
    document.documentElement.lang = next;
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const showToast = useCallback((text: string, tone: ToastState['tone'] = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Public Firestore listeners (siteConfig & active featured tracks)
  useEffect(() => {
    const unsubConfig = subscribeSiteConfig((cfg) => setSiteConfig(cfg));
    const unsubTracks = subscribeFeaturedTracks((items) => setCustomFeatured(items), false);
    return () => {
      unsubConfig();
      unsubTracks();
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          await ensureUserProfile(nextUser);
        } catch {
          // Structured error already logged inside firebase helper
        }
      }
      if (!nextUser) {
        setSavedTracks([]);
        setDownloadHistory([]);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to user's saved library and download history only when verified & signed in
  const uid = user?.uid ?? null;
  const isVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || !isVerified) {
      setSavedTracks([]);
      setDownloadHistory([]);
      return;
    }

    const unsubSaved = subscribeSavedTracks(
      uid,
      (tracks) => setSavedTracks(tracks),
      () => showToast(t.toastLibraryLoadErr, 'error')
    );
    const unsubHistory = subscribeDownloadHistory(
      uid,
      (tracks) => setDownloadHistory(tracks),
      () => showToast(t.toastHistoryLoadErr, 'error')
    );

    return () => {
      unsubSaved();
      unsubHistory();
    };
  }, [authReady, uid, isVerified, showToast, t.toastHistoryLoadErr, t.toastLibraryLoadErr]);

  const savedIds = useMemo(() => new Set(savedTracks.map((tr) => tr.id)), [savedTracks]);

  const formatHistoryDate = useCallback(
    (ts?: { seconds: number } | null): string => {
      if (!ts?.seconds) return t.justNow;
      try {
        return new Date(ts.seconds * 1000).toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      } catch {
        return '—';
      }
    },
    [lang, t.justNow]
  );

  const fetchTrack = useCallback(async (queryText: string): Promise<Track | null> => {
    const cleaned = queryText.replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;

    const response = await fetch(`/api/music/play?q=${encodeURIComponent(cleaned)}`);
    const data = (await response.json()) as SearchApiResponse;
    if (!response.ok || !data.success || !data.track) {
      throw new Error(
        data.error ||
          (lang === 'en' ? 'Song not found. Please try again.' : 'Wimbo haujapatikana. Jaribu tena.')
      );
    }
    return data.track;
  }, [lang]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned) {
      setSearchError(t.searchEmptyError);
      searchInputRef.current?.focus();
      return;
    }
    setView('discover');
    setSearchError('');
    setSearchLoading(true);
    setActiveRowQuery(cleaned);

    try {
      const track = await fetchTrack(cleaned);
      if (track) {
        setFoundTrack(track);
      }
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Could not search right now.'
            : 'Imeshindikana kutafuta wimbo.'
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const handlePlayQuery = async (queryText: string) => {
    if (
      currentTrack &&
      (currentTrack.token || currentTrack.embedId) &&
      currentTrack.query.toLowerCase() === queryText.trim().toLowerCase()
    ) {
      setIsPlaying((prev) => !prev);
      return;
    }

    setSearchError('');
    setActiveRowQuery(queryText);
    setSearchLoading(true);
    try {
      const track = await fetchTrack(queryText);
      if (track) {
        setFoundTrack(track);
        setCurrentTrack(track);
        if (track.audioAvailable === false && !track.embedId) {
          setIsPlaying(false);
          showToast(t.toastTrackUnavailable, 'error');
        } else {
          setIsPlaying(true);
          if (track.audioAvailable === false && track.embedId) {
            setView('discover');
          }
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Could not play track.'
            : 'Imeshindikana kucheza wimbo.';
      setSearchError(msg);
      showToast(msg, 'error');
    } finally {
      setSearchLoading(false);
    }
  };

  const handlePlayTrackObject = async (track: Track) => {
    if (currentTrack?.id === track.id && (currentTrack.token || currentTrack.embedId)) {
      if (currentTrack.audioAvailable === false && currentTrack.embedId) {
        setView('discover');
      }
      setIsPlaying((prev) => !prev);
      return;
    }
    if (track.token && track.audioAvailable !== false) {
      setCurrentTrack(track);
      setIsPlaying(true);
      return;
    }
    if (track.audioAvailable === false && track.embedId) {
      setFoundTrack(track);
      setCurrentTrack(track);
      setView('discover');
      setIsPlaying(true);
      return;
    }
    await handlePlayQuery(track.query || `${track.artist} ${track.title}`);
  };

  const triggerBrowserDownload = (token: string, filename: string) => {
    const link = document.createElement('a');
    link.href = `/api/music/download/${encodeURIComponent(token)}`;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownload = async (
    trackOrQuery: Track | { title: string; artist: string; query: string }
  ) => {
    const isFullTrack = 'id' in trackOrQuery;
    const key = isFullTrack ? trackOrQuery.id : trackOrQuery.query;
    setDownloadingKey(key);

    try {
      let resolved: Track | null = null;
      if (isFullTrack && trackOrQuery.token && typeof trackOrQuery.audioAvailable === 'boolean') {
        resolved = trackOrQuery;
      } else {
        const q = trackOrQuery.query || `${trackOrQuery.artist} ${trackOrQuery.title}`;
        resolved = await fetchTrack(q);
      }

      if (!resolved || !resolved.token) {
        throw new Error(
          lang === 'en'
            ? 'Could not prepare MP3 file. Please try again.'
            : 'Imeshindikana kuandaa faili la MP3. Jaribu tena.'
        );
      }

      if (resolved.audioAvailable === false) {
        setFoundTrack(resolved);
        showToast(t.toastMp3Unavailable, 'info');
        return;
      }

      const safeFilename = `${resolved.artist} - ${resolved.title}.mp3`.replace(
        /[<>:"/\\|?*]/g,
        ''
      );
      triggerBrowserDownload(resolved.token, safeFilename);
      showToast(`${t.toastDownloading}: ${resolved.title}`, 'success');

      if (user && user.emailVerified) {
        try {
          await logDownloadHistory(user, resolved);
        } catch {
          // Non-blocking
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Could not download track.'
            : 'Imeshindikana kupakua wimbo.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleToggleSave = async (track: Track) => {
    if (!user) {
      setAuthModalMode('register');
      setAuthModalOpen(true);
      showToast(t.toastSignInToSave, 'info');
      return;
    }
    if (!user.emailVerified) {
      showToast(t.toastVerifyToSave, 'info');
      return;
    }

    try {
      if (savedIds.has(track.id)) {
        await removeTrackFromLibrary(user, track.id);
        showToast(`${t.toastRemoved}: ${track.title}`, 'info');
      } else {
        await saveTrackToLibrary(user, track);
        showToast(`${t.toastSaved}: ${track.title}`, 'success');
      }
    } catch {
      showToast(t.toastLibraryUpdateErr, 'error');
    }
  };

  const handleDeleteHistoryItem = async (downloadId: string) => {
    if (!user || !user.emailVerified) return;
    try {
      await removeDownloadHistoryItem(user, downloadId);
      showToast(t.toastHistoryDeleted, 'info');
    } catch {
      showToast(t.toastHistoryDeleteErr, 'error');
    }
  };

  const handleClearHistory = async () => {
    if (!user || !user.emailVerified || downloadHistory.length === 0) return;
    try {
      await clearAllDownloadHistory(user);
      showToast(t.toastHistoryCleared, 'info');
    } catch {
      showToast(t.toastHistoryClearErr, 'error');
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setResendingEmail(true);
    try {
      await resendVerificationEmail(user);
      showToast(t.toastVerifySent, 'success');
    } catch {
      showToast(t.toastVerifyWait, 'error');
    } finally {
      setResendingEmail(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!user) return;
    setRefreshingUser(true);
    try {
      await user.reload();
      const refreshed = auth.currentUser;
      setUser(
        refreshed ? Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed) : null
      );
      if (refreshed?.emailVerified) {
        await ensureUserProfile(refreshed);
        showToast(t.toastVerifiedOk, 'success');
      } else {
        showToast(t.toastNotVerifiedYet, 'info');
      }
    } catch {
      showToast(t.toastVerifyCheckErr, 'error');
    } finally {
      setRefreshingUser(false);
    }
  };

  const handleSignOut = async () => {
    await logoutUser();
    if (view === 'admin') setView('discover');
    setMobileMenuOpen(false);
    showToast(t.toastSignedOut, 'info');
  };

  const selectedGenre = useMemo(
    () => GENRE_COLLECTIONS.find((g) => g.id === selectedGenreId) || null,
    [selectedGenreId]
  );

  const displayedPicks = useMemo(() => {
    if (selectedGenre) {
      const matchingCustom = customFeatured
        .filter((f) => f.genre.toLowerCase() === selectedGenre.title.toLowerCase())
        .map((f) => ({ title: f.title, artist: f.artist, query: f.query, genre: f.genre }));
      const base = selectedGenre.tracks.map((tr) => ({ ...tr, genre: selectedGenre.title }));
      return [...matchingCustom, ...base];
    }
    const customRows = customFeatured.map((f) => ({
      title: f.title,
      artist: f.artist,
      query: f.query,
      genre: f.genre,
    }));
    return [...customRows, ...QUICK_PICKS];
  }, [selectedGenre, customFeatured]);

  const filteredSavedTracks = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return savedTracks;
    return savedTracks.filter(
      (tr) => tr.title.toLowerCase().includes(q) || tr.artist.toLowerCase().includes(q)
    );
  }, [savedTracks, libraryFilter]);

  const userInitial = (user?.displayName || user?.email || 'N').charAt(0).toUpperCase();

  const openAuth = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
    setMobileMenuOpen(false);
  };

  const switchView = (next: AppView) => {
    setView(next);
    setMobileMenuOpen(false);
  };

  const navItems: { id: AppView; label: string; icon: typeof Home; count?: number }[] = [
    { id: 'discover', label: t.navDiscover, icon: Home },
    {
      id: 'library',
      label: t.navLibrary,
      icon: Library,
      count: user && isVerified ? savedTracks.length : undefined,
    },
    {
      id: 'history',
      label: t.navHistory,
      icon: History,
      count: user && isVerified ? downloadHistory.length : undefined,
    },
    ...(isAdmin ? [{ id: 'admin' as AppView, label: t.navAdmin, icon: ShieldCheck }] : []),
  ];

  const renderLanguageToggle = () => (
    <div
      className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-0.5"
      role="group"
      aria-label={t.languageLabel}
    >
      <Globe className="ml-1.5 mr-1 h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
      <button
        type="button"
        onClick={() => handleLanguageChange('sw')}
        className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
          lang === 'sw' ? 'bg-[#222228] text-[#F4F3EF]' : 'text-[#A1A1AA] hover:text-[#F4F3EF]'
        }`}
      >
        SW
      </button>
      <button
        type="button"
        onClick={() => handleLanguageChange('en')}
        className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
          lang === 'en' ? 'bg-[#222228] text-[#F4F3EF]' : 'text-[#A1A1AA] hover:text-[#F4F3EF]'
        }`}
      >
        EN
      </button>
    </div>
  );

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between overflow-y-auto">
      <div>
        <div className="flex h-16 items-center justify-between px-5">
          <button
            type="button"
            onClick={() => switchView('discover')}
            className="rounded-md font-display text-2xl font-bold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
          >
            nyoni-play
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label={lang === 'en' ? 'Close menu' : 'Funga menyu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/5 hover:text-[#F4F3EF] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-2 space-y-1 px-3" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon, count }) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchView(id)}
                className={`flex h-11 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1D1D22] text-[#F4F3EF]'
                    : 'text-[#A1A1AA] hover:bg-white/5 hover:text-[#F4F3EF]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[#E5A03D]' : 'text-[#71717A]'}`}
                  />
                  <span>{label}</span>
                </span>
                {typeof count === 'number' && count > 0 && (
                  <span className="font-mono text-xs text-[#71717A] tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mx-5 my-5 h-px bg-white/[0.07]" />

        <div className="px-3">
          <p className="px-3 text-xs font-medium text-[#71717A]">{t.genresHeading}</p>
          <div className="mt-2 space-y-0.5">
            {GENRE_COLLECTIONS.map((genre) => {
              const active = view === 'discover' && selectedGenreId === genre.id;
              return (
                <button
                  key={genre.id}
                  type="button"
                  onClick={() => {
                    setView('discover');
                    setSelectedGenreId((prev) => (prev === genre.id ? null : genre.id));
                    setMobileMenuOpen(false);
                  }}
                  className={`flex h-9 w-full items-center rounded-lg px-3 text-sm transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E5A03D]/10 font-medium text-[#E5A03D]'
                      : 'text-[#A1A1AA] hover:bg-white/5 hover:text-[#F4F3EF]'
                  }`}
                >
                  {genre.title}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mx-5 my-5 h-px bg-white/[0.07]" />

        {/* Join WhatsApp Channel + Language Switcher */}
        <div className="space-y-3 px-3">
          {channelUrl && /^https?:\/\/.+/.test(channelUrl) && (
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-sm font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20 whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5 truncate">
                <MessageCircle className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">{t.joinChannel}</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
            </a>
          )}

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-medium text-[#71717A]">{t.languageLabel}</span>
            {renderLanguageToggle()}
          </div>
        </div>
      </div>

      {/* Bottom Account Section */}
      <div className="mt-4 border-t border-white/[0.07] p-4">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || t.account}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E5A03D]/20 text-sm font-semibold text-[#E5A03D]">
                  {userInitial}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#F4F3EF]">
                  {user.displayName || t.listener}
                </p>
                <p className="truncate text-xs text-[#71717A]">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label={t.signOut}
              title={t.signOut}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/5 hover:text-[#F4F3EF]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => openAuth('register')}
              className="h-10 w-full rounded-lg bg-[#E5A03D] px-4 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B] whitespace-nowrap"
            >
              {t.signUpFree}
            </button>
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="h-9 w-full rounded-lg text-sm font-medium text-[#A1A1AA] transition-colors hover:bg-white/5 hover:text-[#F4F3EF] whitespace-nowrap"
            >
              {t.haveAccount}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const playerActive = Boolean(currentTrack?.token && currentTrack.audioAvailable !== false);

  return (
    <div className="min-h-screen bg-[#0C0C0E] text-[#F4F3EF]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-white/[0.07] bg-[#101013] lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label={lang === 'en' ? 'Close menu' : 'Funga menyu'}
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-[272px] max-w-[82vw] border-r border-white/10 bg-[#101013]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`min-h-screen lg:pl-[248px] ${playerActive ? 'pb-24' : 'pb-12'}`}>
        {/* Top Bar (Clean single-row 3-zone header) */}
        <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0C0C0E]/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-8">
            <div className="flex min-w-0 shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={lang === 'en' ? 'Open menu' : 'Fungua menyu'}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#D4D4D8] hover:bg-white/5 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="font-display text-xl font-bold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0 lg:hidden">
                nyoni-play
              </span>
              <span className="hidden text-sm font-medium text-[#A1A1AA] whitespace-nowrap lg:inline">
                {view === 'discover'
                  ? t.headerDiscover
                  : view === 'library'
                    ? t.headerLibrary
                    : view === 'history'
                      ? t.headerHistory
                      : t.headerAdmin}
              </span>
            </div>

            <nav className="hidden items-center gap-6 md:flex" aria-label="Top navigation">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchView(item.id)}
                  className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    view === item.id ? 'text-[#F4F3EF]' : 'text-[#A1A1AA] hover:text-[#F4F3EF]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-2.5">
              {user ? (
                <button
                  type="button"
                  onClick={() => switchView(isAdmin ? 'admin' : 'library')}
                  className="flex h-10 items-center gap-2 rounded-lg bg-white/[0.06] px-3 text-sm font-medium text-[#F4F3EF] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  <UserCircle2 className="h-4 w-4 text-[#E5A03D]" />
                  <span className="max-w-[120px] truncate">
                    {user.displayName?.split(' ')[0] || t.account}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="h-10 rounded-lg bg-[#E5A03D] px-4 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B] whitespace-nowrap shrink-0"
                >
                  {t.signUp}
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1200px] px-4 pt-6 sm:px-8 sm:pt-8">
          {/* Dynamic Admin Announcement Banner */}
          {activeAnnouncement && (
            <div className="mb-6 flex items-center gap-3 rounded-xl border border-white/10 bg-[#141417] px-4 py-3 text-sm text-[#F4F3EF]">
              <Megaphone className="h-4 w-4 shrink-0 text-[#E5A03D]" />
              <p className="leading-snug">{activeAnnouncement}</p>
            </div>
          )}

          {/* Email Verification Banner (only when signed in via email and unverified) */}
          {user && !user.emailVerified && (
            <div className="mb-6 flex flex-col gap-3 rounded-xl border border-[#E5A03D]/30 bg-[#E5A03D]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#E5A03D]" />
                <div>
                  <p className="text-sm font-medium text-[#F4F3EF]">
                    {t.verifyTitlePrefix} ({user.email})
                  </p>
                  <p className="mt-0.5 text-xs text-[#D4D4D8]">{t.verifyDesc}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resendingEmail}
                  className="h-9 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#F4F3EF] hover:bg-white/10 disabled:opacity-60 whitespace-nowrap"
                >
                  {resendingEmail ? t.sending : t.resend}
                </button>
                <button
                  type="button"
                  onClick={handleCheckVerified}
                  disabled={refreshingUser}
                  className="h-9 rounded-lg bg-[#E5A03D] px-3 text-xs font-semibold text-[#1A140A] hover:bg-[#F0B95B] disabled:opacity-60 whitespace-nowrap"
                >
                  {refreshingUser ? t.checking : t.iVerified}
                </button>
              </div>
            </div>
          )}

          {/* DISCOVER VIEW */}
          {view === 'discover' && (
            <div className="space-y-10">
              {/* Hero Search Banner */}
              <section className="relative min-h-[330px] overflow-hidden rounded-2xl border border-white/[0.08] sm:min-h-[350px]">
                <img
                  src={HERO_BANNER_IMAGE}
                  alt="nyoni-play studio"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0E] via-[#0C0C0E]/75 to-[#0C0C0E]/35" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0C0C0E]/90 via-[#0C0C0E]/55 to-transparent" />

                <div className="relative flex min-h-[330px] flex-col justify-between p-5 sm:min-h-[350px] sm:p-8 lg:p-10">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-medium text-[#D4D4D8]">
                      <span>nyoni-play</span>
                      <span className="mx-2 text-[#71717A]" aria-hidden="true">·</span>
                      <span>{t.heroKicker}</span>
                    </p>
                    <div className="lg:hidden">{renderLanguageToggle()}</div>
                  </div>

                  <div className="mt-8">
                    <h1 className="max-w-2xl font-display text-[clamp(1.75rem,3.6vw,3rem)] font-bold leading-[1.1] tracking-tight text-[#F4F3EF] [text-wrap:balance]">
                      {t.heroTitle}
                    </h1>

                    <form
                      onSubmit={handleSearch}
                      className="mt-5 flex max-w-2xl flex-col gap-2.5 sm:flex-row"
                      role="search"
                    >
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                        <input
                          ref={searchInputRef}
                          type="search"
                          value={searchInput}
                          onChange={(e) => {
                            setSearchInput(e.target.value);
                            if (searchError) setSearchError('');
                          }}
                          maxLength={120}
                          placeholder={t.searchPlaceholder}
                          aria-label={t.searchAria}
                          className="h-12 w-full rounded-xl border border-white/15 bg-[#121216]/90 pl-10 pr-4 text-sm text-[#F4F3EF] placeholder:text-[#A1A1AA] backdrop-blur-md transition-colors focus:border-[#E5A03D] focus:outline-none focus:ring-2 focus:ring-[#E5A03D]/30"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={searchLoading}
                        className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#E5A03D] px-6 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B] disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
                      >
                        {searchLoading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>{t.searching}</span>
                          </>
                        ) : (
                          <span>{t.searchButton}</span>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              </section>

              {/* Inline Search Error */}
              {searchError && (
                <div
                  role="alert"
                  className="flex items-center gap-3 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{searchError}</span>
                </div>
              )}

              {/* Search Result Spotlight / Loading Skeleton */}
              {searchLoading && !foundTrack && (
                <section className="rounded-2xl border border-white/[0.08] bg-[#141417] p-5 sm:p-6">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div className="h-28 w-28 shrink-0 animate-pulse rounded-xl bg-white/[0.06] sm:h-32 sm:w-32" />
                    <div className="flex-1 space-y-3">
                      <div className="h-4 w-24 animate-pulse rounded bg-white/[0.06]" />
                      <div className="h-7 w-2/3 animate-pulse rounded bg-white/[0.06]" />
                      <div className="h-4 w-1/3 animate-pulse rounded bg-white/[0.06]" />
                      <div className="flex gap-3 pt-2">
                        <div className="h-10 w-32 animate-pulse rounded-lg bg-white/[0.06]" />
                        <div className="h-10 w-32 animate-pulse rounded-lg bg-white/[0.06]" />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {foundTrack && (
                <section
                  aria-label={t.resultsLabel}
                  className={`rounded-2xl border border-white/[0.08] bg-[#141417] p-5 transition-opacity sm:p-6 ${
                    searchLoading ? 'opacity-70' : 'opacity-100'
                  }`}
                >
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
                    <Artwork
                      src={foundTrack.thumbnail}
                      alt={foundTrack.title}
                      className="h-28 w-28 shrink-0 rounded-xl sm:h-36 sm:w-36"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#A1A1AA]">
                        <span>{t.resultsLabel}</span>
                        <span className="mx-1.5 text-[#71717A]" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{foundTrack.duration}</span>
                        <span className="mx-1.5 text-[#71717A]" aria-hidden="true">·</span>
                        <span>{t.audioMp3}</span>
                      </p>
                      <h2 className="mt-1.5 truncate font-display text-2xl font-bold text-[#F4F3EF] sm:text-3xl">
                        {foundTrack.title}
                      </h2>
                      <p className="mt-1 truncate text-sm text-[#A1A1AA]">{foundTrack.artist}</p>

                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handlePlayTrackObject(foundTrack)}
                          className="flex h-11 items-center gap-2 rounded-lg bg-[#E5A03D] px-5 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B] whitespace-nowrap"
                        >
                          {currentTrack?.id === foundTrack.id && isPlaying ? (
                            <>
                              <Pause className="h-4 w-4 fill-current" />
                              <span>{t.pause}</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-4 w-4 fill-current" />
                              <span>{t.playNow}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownload(foundTrack)}
                          disabled={downloadingKey === foundTrack.id}
                          className="flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-5 text-sm font-medium text-[#F4F3EF] transition-colors hover:bg-white/10 disabled:opacity-60 whitespace-nowrap"
                        >
                          {downloadingKey === foundTrack.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          <span>{t.downloadMp3}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSave(foundTrack)}
                          className={`flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors whitespace-nowrap ${
                            savedIds.has(foundTrack.id)
                              ? 'border-[#E5A03D]/40 bg-[#E5A03D]/10 text-[#E5A03D]'
                              : 'border-white/10 text-[#D4D4D8] hover:bg-white/5 hover:text-[#F4F3EF]'
                          }`}
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              savedIds.has(foundTrack.id) ? 'fill-current' : ''
                            }`}
                          />
                          <span>{savedIds.has(foundTrack.id) ? t.saved : t.save}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {currentTrack?.id === foundTrack.id &&
                    isPlaying &&
                    foundTrack.audioAvailable === false &&
                    foundTrack.embedId && (
                      <div className="mt-5 overflow-hidden rounded-xl border border-white/10 bg-black">
                        <div className="aspect-video w-full">
                          <iframe
                            title={foundTrack.title}
                            src={`https://www.youtube.com/embed/${encodeURIComponent(foundTrack.embedId)}?autoplay=1&rel=0`}
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                            className="h-full w-full border-0"
                          />
                        </div>
                      </div>
                    )}

                  {foundTrack.audioAvailable === false && (
                    <p className="mt-4 text-xs text-[#A1A1AA]">{t.embedNotice}</p>
                  )}
                </section>
              )}

              {/* Join WhatsApp Channel Strip */}
              {channelUrl && /^https?:\/\/.+/.test(channelUrl) && (
                <section className="flex flex-col gap-4 rounded-2xl border border-emerald-500/20 bg-[#111715] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <MessageCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-display text-base font-bold text-[#F4F3EF]">
                        {t.joinChannel}
                      </p>
                      <p className="text-xs text-[#A1A1AA]">{t.joinChannelSub}</p>
                    </div>
                  </div>
                  <a
                    href={channelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 text-sm font-semibold text-[#071A12] transition-colors hover:bg-emerald-400 whitespace-nowrap"
                  >
                    <span>{t.joinChannel}</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </section>
              )}

              {/* Curated Genre Collections */}
              <section>
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-xl font-bold text-[#F4F3EF] sm:text-2xl">
                    {t.chooseGenre}
                  </h2>
                  {selectedGenre && (
                    <button
                      type="button"
                      onClick={() => setSelectedGenreId(null)}
                      className="text-xs font-medium text-[#E5A03D] hover:underline whitespace-nowrap"
                    >
                      {t.showAll}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  {GENRE_COLLECTIONS.map((genre) => {
                    const active = selectedGenreId === genre.id;
                    return (
                      <button
                        key={genre.id}
                        type="button"
                        onClick={() =>
                          setSelectedGenreId((prev) => (prev === genre.id ? null : genre.id))
                        }
                        className={`group rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#E5A03D]/60 bg-[#1B1813]'
                            : 'border-white/[0.07] bg-[#141417] hover:bg-[#19191E]'
                        }`}
                      >
                        <Artwork
                          src={genre.image}
                          alt={genre.title}
                          className="aspect-square w-full rounded-lg"
                          imgClassName="transition-transform duration-300 group-hover:scale-105"
                        />
                        <p className="mt-3 text-sm font-semibold text-[#F4F3EF]">{genre.title}</p>
                        <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">
                          {lang === 'en' ? genre.subtitleEn : genre.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Compact Track Picks Table */}
              <section>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-[#F4F3EF] sm:text-2xl">
                    {selectedGenre ? `${t.genreSongsPrefix} ${selectedGenre.title}` : t.quickPicks}
                  </h2>
                  <span className="text-xs text-[#A1A1AA]">{t.picksHint}</span>
                </div>

                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.07]">
                  {displayedPicks.map((item, idx) => {
                    const isRowActive =
                      currentTrack?.query.toLowerCase() === item.query.toLowerCase();
                    const isRowLoading = searchLoading && activeRowQuery === item.query;
                    const isRowDownloading = downloadingKey === item.query;

                    return (
                      <div
                        key={`${item.query}_${idx}`}
                        className={`flex items-center justify-between gap-3 px-2 py-3 transition-colors hover:bg-white/[0.03] sm:px-3 ${
                          isRowActive ? 'bg-[#E5A03D]/[0.06]' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handlePlayQuery(item.query)}
                          className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                        >
                          <span className="w-6 shrink-0 font-mono text-xs text-[#71717A] tabular-nums">
                            {isRowLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5A03D]" />
                            ) : isRowActive && isPlaying ? (
                              <Pause className="h-3.5 w-3.5 fill-current text-[#E5A03D]" />
                            ) : (
                              String(idx + 1).padStart(2, '0')
                            )}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`truncate text-sm font-medium ${
                                isRowActive ? 'text-[#E5A03D]' : 'text-[#F4F3EF]'
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="truncate text-xs text-[#A1A1AA]">
                              <span>{item.artist}</span>
                              <span className="mx-1.5 text-[#52525B]" aria-hidden="true">·</span>
                              <span>{item.genre}</span>
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePlayQuery(item.query)}
                            aria-label={`${t.playNow} ${item.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#D4D4D8] transition-colors hover:bg-white/10 hover:text-[#F4F3EF]"
                          >
                            {isRowActive && isPlaying ? (
                              <Pause className="h-4 w-4 fill-current text-[#E5A03D]" />
                            ) : (
                              <Play className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(item)}
                            disabled={isRowDownloading}
                            aria-label={`${t.download} ${item.title}`}
                            className="flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-medium text-[#F4F3EF] transition-colors hover:bg-white/10 disabled:opacity-60 whitespace-nowrap"
                          >
                            {isRowDownloading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">{t.download}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* LIBRARY VIEW */}
          {view === 'library' && (
            <section className="space-y-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-3xl font-bold text-[#F4F3EF]">
                    {t.libraryTitle}
                  </h1>
                  <p className="mt-1 text-sm text-[#A1A1AA]">{t.librarySub}</p>
                </div>
                {user && isVerified && savedTracks.length > 0 && (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                    <input
                      type="search"
                      value={libraryFilter}
                      onChange={(e) => setLibraryFilter(e.target.value)}
                      placeholder={t.filterPlaceholder}
                      className="h-10 w-full rounded-lg border border-white/10 bg-[#141417] pl-9 pr-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-8 text-center sm:p-12">
                  <Music className="mx-auto h-10 w-10 text-[#E5A03D]" />
                  <h2 className="mt-4 font-display text-xl font-bold text-[#F4F3EF]">
                    {t.libraryEmptyGuestTitle}
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#A1A1AA]">
                    {t.libraryEmptyGuestDesc}
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => openAuth('register')}
                      className="h-11 rounded-lg bg-[#E5A03D] px-6 text-sm font-semibold text-[#1A140A] hover:bg-[#F0B95B]"
                    >
                      {t.registerNow}
                    </button>
                    <button
                      type="button"
                      onClick={() => openAuth('login')}
                      className="h-11 rounded-lg border border-white/15 px-6 text-sm font-medium text-[#F4F3EF] hover:bg-white/5"
                    >
                      {t.signIn}
                    </button>
                  </div>
                </div>
              ) : filteredSavedTracks.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-8 text-center sm:p-12">
                  <Heart className="mx-auto h-9 w-9 text-[#71717A]" />
                  <p className="mt-3 text-base font-medium text-[#F4F3EF]">
                    {savedTracks.length === 0 ? t.libraryEmpty : t.libraryNoMatch}
                  </p>
                  <p className="mt-1 text-sm text-[#A1A1AA]">{t.libraryEmptyHint}</p>
                  <button
                    type="button"
                    onClick={() => switchView('discover')}
                    className="mt-5 h-10 rounded-lg bg-[#E5A03D] px-5 text-sm font-semibold text-[#1A140A] hover:bg-[#F0B95B]"
                  >
                    {t.browseSongs}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.07]">
                  {filteredSavedTracks.map((track) => {
                    const active = currentTrack?.id === track.id;
                    return (
                      <div
                        key={track.id}
                        className="flex items-center justify-between gap-3 px-2 py-3 hover:bg-white/[0.03] sm:px-3"
                      >
                        <button
                          type="button"
                          onClick={() => handlePlayTrackObject(track)}
                          className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                        >
                          <Artwork
                            src={track.thumbnail}
                            alt={track.title}
                            className="h-12 w-12 shrink-0 rounded-md"
                          />
                          <div className="min-w-0">
                            <p
                              className={`truncate text-sm font-medium ${
                                active ? 'text-[#E5A03D]' : 'text-[#F4F3EF]'
                              }`}
                            >
                              {track.title}
                            </p>
                            <p className="truncate text-xs text-[#A1A1AA]">
                              <span>{track.artist}</span>
                              <span className="mx-1.5 text-[#52525B]" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{track.duration}</span>
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownload(track)}
                            disabled={downloadingKey === track.id}
                            aria-label={`${t.download} ${track.title}`}
                            className="flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-medium text-[#F4F3EF] hover:bg-white/10 disabled:opacity-60"
                          >
                            {downloadingKey === track.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">{t.download}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSave(track)}
                            aria-label={`${t.toastRemoved} ${track.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/5 hover:text-red-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* HISTORY VIEW */}
          {view === 'history' && (
            <section className="space-y-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-3xl font-bold text-[#F4F3EF]">
                    {t.historyTitle}
                  </h1>
                  <p className="mt-1 text-sm text-[#A1A1AA]">{t.historySub}</p>
                </div>
                {user && isVerified && downloadHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="flex h-10 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-[#D4D4D8] hover:bg-white/5 hover:text-[#F4F3EF] whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t.clearHistory}</span>
                  </button>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-8 text-center sm:p-12">
                  <History className="mx-auto h-10 w-10 text-[#E5A03D]" />
                  <h2 className="mt-4 font-display text-xl font-bold text-[#F4F3EF]">
                    {t.historyGuestTitle}
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#A1A1AA]">
                    {t.historyGuestDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => openAuth('register')}
                    className="mt-6 h-11 rounded-lg bg-[#E5A03D] px-6 text-sm font-semibold text-[#1A140A] hover:bg-[#F0B95B]"
                  >
                    {t.registerNow}
                  </button>
                </div>
              ) : downloadHistory.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-8 text-center sm:p-12">
                  <Download className="mx-auto h-9 w-9 text-[#71717A]" />
                  <p className="mt-3 text-base font-medium text-[#F4F3EF]">{t.historyEmpty}</p>
                  <button
                    type="button"
                    onClick={() => switchView('discover')}
                    className="mt-5 h-10 rounded-lg bg-[#E5A03D] px-5 text-sm font-semibold text-[#1A140A] hover:bg-[#F0B95B]"
                  >
                    {t.discoverSongs}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.07]">
                  {downloadHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-2 py-3 hover:bg-white/[0.03] sm:px-3"
                    >
                      <button
                        type="button"
                        onClick={() => handlePlayTrackObject(item)}
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                      >
                        <Artwork
                          src={item.thumbnail}
                          alt={item.title}
                          className="h-12 w-12 shrink-0 rounded-md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#F4F3EF]">{item.title}</p>
                          <p className="truncate text-xs text-[#A1A1AA]">
                            <span>{item.artist}</span>
                            <span className="mx-1.5 text-[#52525B]" aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatHistoryDate(item.createdAt)}</span>
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownload(item)}
                          disabled={downloadingKey === item.id}
                          aria-label={`${t.downloadAgain} ${item.title}`}
                          className="flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-medium text-[#F4F3EF] hover:bg-white/10 disabled:opacity-60 whitespace-nowrap"
                        >
                          {downloadingKey === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden sm:inline">{t.downloadAgain}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHistoryItem(item.id)}
                          aria-label={`${t.toastHistoryDeleted} ${item.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/5 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ADMIN PANEL VIEW */}
          {view === 'admin' && (
            <AdminPanel
              user={user}
              isAdmin={isAdmin}
              lang={lang}
              siteConfig={siteConfig}
              onNotify={showToast}
            />
          )}

          {/* Quiet Footer */}
          <footer className="mt-16 flex flex-col items-start justify-between gap-3 border-t border-white/[0.07] py-8 text-xs text-[#71717A] sm:flex-row sm:items-center">
            <p>© 2026 nyoni-play</p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => switchView('discover')}
                className="hover:text-[#F4F3EF]"
              >
                {t.footerDiscover}
              </button>
              <button
                type="button"
                onClick={() => switchView('library')}
                className="hover:text-[#F4F3EF]"
              >
                {t.footerLibrary}
              </button>
              <button
                type="button"
                onClick={() => switchView('history')}
                className="hover:text-[#F4F3EF]"
              >
                {t.footerHistory}
              </button>
              {channelUrl && /^https?:\/\/.+/.test(channelUrl) && (
                <a
                  href={channelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:text-emerald-300"
                >
                  {t.joinChannel}
                </a>
              )}
            </div>
          </footer>
        </main>
      </div>

      {/* Persistent Bottom Player */}
      <PlayerBar
        track={currentTrack}
        lang={lang}
        isPlaying={isPlaying}
        isSaved={Boolean(currentTrack && savedIds.has(currentTrack.id))}
        isDownloading={Boolean(currentTrack && downloadingKey === currentTrack.id)}
        onTogglePlay={() => setIsPlaying((prev) => !prev)}
        onDownload={handleDownload}
        onToggleSave={handleToggleSave}
        onPlaybackError={(msg) => {
          if (currentTrack?.embedId) {
            const fallbackTrack: Track = { ...currentTrack, audioAvailable: false };
            setCurrentTrack(fallbackTrack);
            setFoundTrack((prev) =>
              prev && prev.id === currentTrack.id ? { ...prev, audioAvailable: false } : prev
            );
            setView('discover');
            setIsPlaying(true);
            showToast(t.toastFallbackPlayer, 'info');
          } else {
            setIsPlaying(false);
            showToast(msg, 'error');
          }
        }}
        onEnded={() => setIsPlaying(false)}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        lang={lang}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(msg) => showToast(msg, 'success')}
      />

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur-md transition-all ${
            playerActive ? 'bottom-20 sm:bottom-24' : 'bottom-5'
          } ${
            toast.tone === 'success'
              ? 'border-emerald-500/30 bg-[#131D19]/95 text-emerald-100'
              : toast.tone === 'error'
                ? 'border-red-500/30 bg-[#1E1415]/95 text-red-100'
                : 'border-white/15 bg-[#18181D]/95 text-[#F4F3EF]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <Music className="h-4 w-4 shrink-0 text-[#E5A03D]" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
