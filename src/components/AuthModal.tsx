import { useState, type FormEvent } from 'react';
import { X, Mail, Lock, User as UserIcon, Loader2 } from 'lucide-react';
import {
  loginWithEmail,
  registerWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { TRANSLATIONS } from '../lib/i18n';
import type { Language } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  lang: Language;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function formatAuthError(error: unknown, lang: Language): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  if (lang === 'en') {
    switch (code) {
      case 'auth/unauthorized-domain':
        return `This domain (${window.location.hostname}) is not authorized in Firebase yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
      case 'auth/popup-blocked':
        return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
      case 'auth/network-request-failed':
        return 'Network error. Check your connection and try again.';
      case 'auth/configuration-not-found':
        return 'Firebase Sign-in is not configured yet for this project. Enable Google and Email/Password in Firebase Console → Authentication → Sign-in method.';
      case 'auth/email-already-in-use':
        return 'This email is already registered. Try signing in instead.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password must be at least 6 characters.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Incorrect email or password.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in window was closed before finishing.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-up is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In for now.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment and try again.';
      default:
        return code
          ? `Could not complete sign-in (${code}). Please try again.`
          : 'Could not complete sign-in. Please try again.';
    }
  }

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain hii (${window.location.hostname}) haijaongezwa kwenye Firebase bado. Iongeze kwenye Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-blocked':
      return 'Kivinjari kimezuia kidirisha cha kuingia. Ruhusu popups kwenye tovuti hii kisha jaribu tena.';
    case 'auth/network-request-failed':
      return 'Tatizo la mtandao. Angalia intaneti yako kisha jaribu tena.';
    case 'auth/configuration-not-found':
      return 'Mfumo wa kuingia haujawashwa kwenye Firebase Console (Authentication → Sign-in method).';
    case 'auth/email-already-in-use':
      return 'Barua pepe hii tayari imesajiliwa. Jaribu kuingia badala yake.';
    case 'auth/invalid-email':
      return 'Andika barua pepe sahihi.';
    case 'auth/weak-password':
      return 'Nenosiri linapaswa kuwa na angalau herufi 6.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Barua pepe au nenosiri si sahihi.';
    case 'auth/popup-closed-by-user':
      return 'Kidirisha cha Google kilifungwa kabla ya kukamilisha.';
    case 'auth/operation-not-allowed':
      return 'Usajili wa barua pepe haujawashwa bado kwenye Firebase Console (Authentication → Sign-in method → Email/Password). Tumia Google sasa hivi!';
    case 'auth/too-many-requests':
      return 'Majaribio mengi. Subiri kidogo kisha jaribu tena.';
    default:
      return code
        ? `Imeshindikana kukamilisha (${code}). Tafadhali jaribu tena.`
        : 'Imeshindikana kukamilisha. Tafadhali jaribu tena.';
  }
}

export function AuthModal({
  isOpen,
  lang,
  initialMode = 'register',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onSuccess(
        lang === 'en'
          ? 'Welcome to nyoni-play! Your account is ready.'
          : 'Karibu kwenye nyoni-play! Akaunti yako iko tayari.'
      );
      onClose();
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && !displayName.trim()) {
      setError(lang === 'en' ? 'Please enter your name.' : 'Tafadhali andika jina lako.');
      return;
    }
    if (!email.trim() || !password) {
      setError(lang === 'en' ? 'Enter email and password.' : 'Jaza barua pepe na nenosiri.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError(
        lang === 'en'
          ? 'Password must be at least 6 characters.'
          : 'Nenosiri linapaswa kuwa na angalau herufi 6.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(displayName, email, password);
        onSuccess(
          lang === 'en'
            ? 'Account created! Check your email to verify and unlock saving.'
            : 'Akaunti imeundwa! Angalia barua pepe yako kuthibitisha ili kuhifadhi nyimbo.'
        );
      } else {
        const user = await loginWithEmail(email, password);
        onSuccess(
          user.emailVerified
            ? lang === 'en'
              ? 'Signed in to nyoni-play.'
              : 'Umeingia kwenye nyoni-play.'
            : lang === 'en'
              ? 'Signed in. Verify your email to save songs to your library.'
              : 'Umeingia. Thibitisha barua pepe yako ili kuhifadhi nyimbo kwenye maktaba.'
        );
      }
      setDisplayName('');
      setEmail('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#141417] p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'en' ? 'Close' : 'Funga'}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/5 hover:text-[#F4F3EF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pr-8">
          <h2 id="auth-modal-title" className="font-display text-2xl font-bold text-[#F4F3EF]">
            {mode === 'register' ? t.authRegisterTitle : t.authLoginTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[#A1A1AA]">{t.authSubtitle}</p>
        </div>

        <div className="mt-6 flex rounded-lg border border-white/5 bg-[#0C0C0E] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-[#222228] text-[#F4F3EF]'
                : 'text-[#A1A1AA] hover:text-[#F4F3EF]'
            }`}
          >
            {t.signUp}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-[#222228] text-[#F4F3EF]'
                : 'text-[#A1A1AA] hover:text-[#F4F3EF]'
            }`}
          >
            {t.signIn}
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleLoading || loading}
          className="mt-5 flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-white/15 bg-[#1C1C21] px-4 text-sm font-medium text-[#F4F3EF] transition-colors hover:bg-[#25252C] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
        >
          {googleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12Z"
              />
            </svg>
          )}
          <span className="whitespace-nowrap">{t.continueGoogle}</span>
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-[#71717A]">
          <span className="h-px flex-1 bg-white/10" />
          <span>{t.orEmail}</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-[#D4D4D8]">
                {t.fullName}
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                <input
                  id="auth-name"
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.fullNamePlaceholder}
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0C0C0E] pl-10 pr-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none focus:ring-1 focus:ring-[#E5A03D]"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-[#D4D4D8]">
              {t.email}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                id="auth-email"
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0C0C0E] pl-10 pr-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none focus:ring-1 focus:ring-[#E5A03D]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-[#D4D4D8]">
              {t.password}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0C0C0E] pl-10 pr-3 text-sm text-[#F4F3EF] placeholder:text-[#71717A] focus:border-[#E5A03D] focus:outline-none focus:ring-1 focus:ring-[#E5A03D]"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E5A03D] px-4 text-sm font-semibold text-[#1A140A] transition-colors hover:bg-[#F0B95B] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === 'register' ? t.createAccount : t.signInNow}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
