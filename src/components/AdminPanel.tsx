import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ShieldCheck,
  Settings,
  Music2,
  Users,
  Trash2,
  Plus,
  Loader2,
  ExternalLink,
  Save,
} from 'lucide-react';
import type { FeaturedTrack, Language, SiteConfig, UserProfile } from '../types';
import {
  addFeaturedTrack,
  deleteFeaturedTrack,
  listUsersForAdmin,
  saveSiteConfig,
  subscribeFeaturedTracks,
} from '../lib/firebase';
import { TRANSLATIONS } from '../lib/i18n';

interface AdminPanelProps {
  user: User | null;
  isAdmin: boolean;
  lang: Language;
  siteConfig: SiteConfig;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type AdminTab = 'settings' | 'tracks' | 'users';

export function AdminPanel({ user, isAdmin, lang, siteConfig, onNotify }: AdminPanelProps) {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<AdminTab>('settings');

  // Settings form state
  const [channelUrl, setChannelUrl] = useState(siteConfig.channelUrl);
  const [announcementSw, setAnnouncementSw] = useState(siteConfig.announcementSw);
  const [announcementEn, setAnnouncementEn] = useState(siteConfig.announcementEn);
  const [showAnnouncement, setShowAnnouncement] = useState(siteConfig.showAnnouncement);
  const [savingSettings, setSavingSettings] = useState(false);

  // Featured tracks state
  const [featuredTracks, setFeaturedTracks] = useState<FeaturedTrack[]>([]);
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackGenre, setTrackGenre] = useState('Bongo Flava');
  const [trackQuery, setTrackQuery] = useState('');
  const [addingTrack, setAddingTrack] = useState(false);

  // Registered users state
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState('');

  useEffect(() => {
    setChannelUrl(siteConfig.channelUrl);
    setAnnouncementSw(siteConfig.announcementSw);
    setAnnouncementEn(siteConfig.announcementEn);
    setShowAnnouncement(siteConfig.showAnnouncement);
  }, [
    siteConfig.channelUrl,
    siteConfig.announcementSw,
    siteConfig.announcementEn,
    siteConfig.showAnnouncement,
  ]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeFeaturedTracks((items) => setFeaturedTracks(items), true);
    return unsub;
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || tab !== 'users') return;
    let active = true;
    setLoadingUsers(true);
    setUsersError('');
    listUsersForAdmin()
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch(() => {
        if (active) setUsersError(t.adminUsersErr);
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, tab, t.adminUsersErr]);

  if (!user || !isAdmin) {
    return (
      <section className="rounded-2xl border border-white/[0.08] bg-[#141417] p-8 text-center sm:p-12">
        <ShieldCheck className="mx-auto h-10 w-10 text-[#71717A]" />
        <h1 className="mt-4 font-display text-2xl font-bold text-[#F4F3EF]">
          {t.adminDeniedTitle}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#A1A1AA]">{t.adminDeniedDesc}</p>
      </section>
    );
  }

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveSiteConfig(user, {
        channelUrl,
        announcementSw,
        announcementEn,
        showAnnouncement,
      });
      onNotify(t.adminSettingsSaved, 'success');
    } catch {
      onNotify(t.adminSettingsErr, 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!trackTitle.trim() || !trackArtist.trim()) return;
    setAddingTrack(true);
    try {
      await addFeaturedTrack(user, {
        title: trackTitle,
        artist: trackArtist,
        genre: trackGenre,
        query: trackQuery.trim() || `${trackArtist.trim()} ${trackTitle.trim()}`,
      });
      setTrackTitle('');
      setTrackArtist('');
      setTrackQuery('');
      onNotify(t.adminTrackAdded, 'success');
    } catch {
      onNotify(t.adminTrackErr, 'error');
    } finally {
      setAddingTrack(false);
    }
  };

  const handleDeleteTrack = async (id: string) => {
    try {
      await deleteFeaturedTrack(id);
      onNotify(t.adminTrackDeleted, 'info');
    } catch {
      onNotify(t.adminTrackErr, 'error');
    }
  };

  const formatDate = (ts?: { seconds: number } | null): string => {
    if (!ts?.seconds) return '—';
    try {
      return new Date(ts.seconds * 1000).toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#F4F3EF]">{t.adminTitle}</h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">{t.adminSub}</p>
      </div>

      {/* Overview Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#141417] p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">{t.adminStatTracks}</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#F4F3EF] tabular-nums">
            {featuredTracks.length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#141417] p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">{t.adminStatUsers}</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#F4F3EF] tabular-nums">
            {users.length > 0 ? users.length : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#141417] p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">{t.adminStatChannel}</p>
          <p className="mt-2 font-display text-xl font-bold text-[#E5A03D]">
            {siteConfig.channelUrl ? t.adminActive : t.adminNotSet}
          </p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex rounded-lg border border-white/[0.07] bg-[#101013] p-1">
        {(
          [
            { id: 'settings', label: t.adminTabSettings, icon: Settings },
            { id: 'tracks', label: t.adminTabTracks, icon: Music2 },
            { id: 'users', label: t.adminTabUsers, icon: Users },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-[#222228] text-[#F4F3EF]'
                : 'text-[#A1A1AA] hover:text-[#F4F3EF]'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: Site Settings */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl space-y-5 rounded-2xl border border-white/[0.08] bg-[#141417] p-5 sm:p-6"
        >
          <div>
            <label htmlFor="admin-channel-url" className="mb-1.5 block text-xs font-medium text-[#D4D4D8]">
              {t.adminChannelLabel}
            </label>
            <div className="flex gap-2">
              <input
                id="admin-channel-url"
                type="url"
                maxLength={300}
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                placeholder="https://whatsapp.com/channel/..."
                className="h-11 flex-1 rounded-lg border border-white/10 bg-[#0C0C0E] px-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
              />
              {channelUrl && /^https?:\/\/.+/.test(channelUrl) && (
                <a
                  href={channelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open channel"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D4D4D8] hover:bg-white/10 hover:text-[#F4F3EF]"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
            <p className="mt-1.5 text-xs text-[#71717A]">{t.adminChannelHelp}</p>
          </div>

          <label className="flex cursor-pointer items-center gap-3 text-sm text-[#F4F3EF]">
            <input
              type="checkbox"
              checked={showAnnouncement}
              onChange={(e) => setShowAnnouncement(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 accent-[#E5A03D]"
            />
            <span>{t.adminShowBanner}</span>
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-ann-sw" className="mb-1.5 block text-xs font-medium text-[#D4D4D8]">
                {t.adminAnnSw}
              </label>
              <textarea
                id="admin-ann-sw"
                rows={3}
                maxLength={240}
                value={announcementSw}
                onChange={(e) => setAnnouncementSw(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0C0C0E] p-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="admin-ann-en" className="mb-1.5 block text-xs font-medium text-[#D4D4D8]">
                {t.adminAnnEn}
              </label>
              <textarea
                id="admin-ann-en"
                rows={3}
                maxLength={240}
                value={announcementEn}
                onChange={(e) => setAnnouncementEn(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0C0C0E] p-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-[#E5A03D] px-6 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B] disabled:opacity-60"
          >
            {savingSettings ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{savingSettings ? t.adminSaving : t.adminSaveSettings}</span>
          </button>
        </form>
      )}

      {/* Tab 2: Curated Featured Tracks */}
      {tab === 'tracks' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddTrack}
            className="rounded-2xl border border-white/[0.08] bg-[#141417] p-5 sm:p-6"
          >
            <h2 className="font-display text-lg font-bold text-[#F4F3EF]">{t.adminAddTrackTitle}</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                required
                maxLength={180}
                value={trackTitle}
                onChange={(e) => setTrackTitle(e.target.value)}
                placeholder={t.adminTrackTitleLabel}
                className="h-11 rounded-lg border border-white/10 bg-[#0C0C0E] px-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
              />
              <input
                type="text"
                required
                maxLength={120}
                value={trackArtist}
                onChange={(e) => setTrackArtist(e.target.value)}
                placeholder={t.adminTrackArtistLabel}
                className="h-11 rounded-lg border border-white/10 bg-[#0C0C0E] px-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
              />
              <select
                value={trackGenre}
                onChange={(e) => setTrackGenre(e.target.value)}
                className="h-11 rounded-lg border border-white/10 bg-[#0C0C0E] px-3 text-sm text-[#F4F3EF] focus:border-[#E5A03D] focus:outline-none"
              >
                <option value="Bongo Flava">Bongo Flava</option>
                <option value="Afrobeats">Afrobeats</option>
                <option value="Amapiano">Amapiano</option>
                <option value="Kimataifa">Kimataifa</option>
              </select>
              <input
                type="text"
                maxLength={140}
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
                placeholder={t.adminTrackQueryLabel}
                className="h-11 rounded-lg border border-white/10 bg-[#0C0C0E] px-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={addingTrack}
              className="mt-4 flex h-10 items-center gap-2 rounded-lg bg-[#E5A03D] px-5 text-sm font-semibold text-[#1A140A] hover:bg-[#F0B95B] disabled:opacity-60"
            >
              {addingTrack ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>{t.adminAddTrackBtn}</span>
            </button>
          </form>

          {featuredTracks.length === 0 ? (
            <p className="rounded-xl border border-white/[0.07] bg-[#141417] p-6 text-sm text-[#A1A1AA]">
              {t.adminNoCustomTracks}
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.07]">
              {featuredTracks.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-2 py-3 hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#F4F3EF]">{item.title}</p>
                    <p className="truncate text-xs text-[#A1A1AA]">
                      <span>{item.artist}</span>
                      <span className="mx-1.5 text-[#52525B]" aria-hidden="true">·</span>
                      <span>{item.genre}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTrack(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/5 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Registered Users */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141417] overflow-hidden">
          {loadingUsers ? (
            <div className="flex items-center justify-center p-10 text-sm text-[#A1A1AA]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>...</span>
            </div>
          ) : usersError ? (
            <p className="p-6 text-sm text-red-200">{usersError}</p>
          ) : users.length === 0 ? (
            <p className="p-6 text-sm text-[#A1A1AA]">{t.adminUsersEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/[0.07] text-xs text-[#A1A1AA]">
                  <tr>
                    <th className="px-5 py-3 font-medium">{t.adminUserColName}</th>
                    <th className="px-5 py-3 font-medium">{t.adminUserColEmail}</th>
                    <th className="px-5 py-3 text-right font-medium">{t.adminUserColJoined}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 font-medium text-[#F4F3EF] whitespace-nowrap">
                        {u.displayName}
                      </td>
                      <td className="px-5 py-3 text-[#A1A1AA] whitespace-nowrap">{u.email}</td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-[#A1A1AA] tabular-nums whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
