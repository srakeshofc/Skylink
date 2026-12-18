import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Video,
  MessageSquare,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  logOut,
  resendVerification,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import { SkylinkLogo } from './BrandMark';

type AuthMode = 'welcome' | 'login' | 'signup' | 'forgot';

interface AuthScreenProps {
  unverifiedUser: User | null;
  onRefreshVerification: () => Promise<void>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function AuthScreen({
  unverifiedUser,
  onRefreshVerification,
  theme,
  onToggleTheme,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('welcome');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        await resetPassword(email.trim());
        setNotice('Password reset instructions have been sent to your email.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to send reset email.';
        if (msg.includes('operation-not-allowed')) {
          setError(
            'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In or enable Email/Password under Authentication > Sign-in method.',
          );
        } else {
          setError(msg.replace('Firebase: ', ''));
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && displayName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email.trim(), password, displayName.trim());
        setNotice('Account created. Please check your inbox to verify your email.');
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password provider is not enabled yet in Firebase Console. Please sign in with Google below or enable Email/Password in Firebase Console > Authentication > Sign-in method.',
        );
      } else {
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setLoading(false);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center items-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
          <div className="flex items-center gap-3 mb-6">
            <SkylinkLogo size={36} />
            <span className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Skylink
            </span>
          </div>
          <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Verify your email address
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            We sent a verification link to{' '}
            <span className="font-medium text-slate-900 dark:text-slate-200">
              {unverifiedUser.email}
            </span>
            . Verify your inbox to unlock encrypted messaging and HD calling.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <button
              onClick={async () => {
                setLoading(true);
                setError(null);
                try {
                  await onRefreshVerification();
                } catch {
                  setError('Could not verify status yet. Please click the link in your email.');
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0078D4] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0263B0] transition-colors disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {loading ? 'Checking...' : 'I have verified my email'}
            </button>
            <button
              onClick={async () => {
                setLoading(true);
                setError(null);
                try {
                  await resendVerification();
                  setNotice('Verification email sent again.');
                } catch (err: unknown) {
                  setError(err instanceof Error ? err.message : 'Failed to resend email.');
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Resend verification email
            </button>
            <button
              onClick={() => logOut()}
              className="mt-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Sign out and use another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <button
            onClick={() => setMode('welcome')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
          >
            <SkylinkLogo size={32} />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Skylink
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a href="#features" className="hover:text-[#0078D4] transition-colors whitespace-nowrap shrink-0">
              Messaging
            </a>
            <a href="#calling" className="hover:text-[#0078D4] transition-colors whitespace-nowrap shrink-0">
              HD Calling
            </a>
            <a href="#security" className="hover:text-[#0078D4] transition-colors whitespace-nowrap shrink-0">
              Privacy
            </a>
            <button
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 hover:text-[#0078D4] transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
              className="rounded-lg bg-[#0078D4] px-4 py-2 text-sm font-medium text-white hover:bg-[#0263B0] transition-colors whitespace-nowrap shrink-0"
            >
              {mode === 'login' ? 'Create Account' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {mode === 'welcome' ? (
        <main className="flex-1">
          <section className="mx-auto max-w-7xl px-6 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-sm font-medium text-[#0078D4] dark:text-sky-400">
                  Real-time messaging · HD audio & video · Encrypted chats
                </p>
                <h1 className="mt-4 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
                  Crystal-clear conversations built for teams and everyday connections.
                </h1>
                <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  Connect instantly through private encrypted messaging, group collaboration rooms,
                  high-definition WebRTC audio and video calls, and screen sharing across desktop and mobile.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-[#0078D4] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0263B0] transition-colors shadow-sm disabled:opacity-50"
                  >
                    <span>{loading ? 'Connecting...' : 'Continue with Google'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setMode('login')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Sign in with email
                  </button>
                </div>

                {error && (
                  <p className="mt-4 text-sm text-red-600 dark:text-red-400">{error}</p>
                )}

                <div className="mt-10 grid grid-cols-3 gap-6 border-t border-slate-200 dark:border-slate-800 pt-8">
                  <div>
                    <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      WebRTC HD
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Peer-to-peer audio, video, and screen sharing
                    </p>
                  </div>
                  <div>
                    <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      ECDH E2EE
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Client-side AES-256-GCM encryption for private chats
                    </p>
                  </div>
                  <div>
                    <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Group Rooms
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Admin controls, file sharing, and conferences
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 min-h-[340px]">
                  <img
                    src="/src/assets/images/skylink_onboarding_hero_1797606553975.jpg"
                    alt="Person collaborating at a bright modern desk using Skylink"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                  <div className="absolute bottom-6 left-6 right-6 text-white">
                    <p className="text-xs font-medium text-sky-300">
                      Direct & Group Workspaces
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold">
                      Instant presence, live typing, reactions, and crystal-clear calls in one workspace.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="features" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
            <div className="mx-auto max-w-7xl px-6 py-16 grid grid-cols-1 md:grid-cols-3 gap-10">
              <div id="calling">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-950 text-[#0078D4] dark:text-sky-400">
                  <Video className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  One-to-One & Group Calling
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Launch audio calls, HD video meetings, screen sharing, picture-in-picture windows,
                  and host participant controls with real-time WebRTC signaling.
                </p>
              </div>
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-950 text-[#0078D4] dark:text-sky-400">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Rich Real-Time Messaging
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Reply, forward, edit, pin, bookmark, react with emojis or stickers, share documents
                  and media, and see live typing and read receipts.
                </p>
              </div>
              <div id="security">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-950 text-[#0078D4] dark:text-sky-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Security & Privacy First
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  End-to-end encryption for private conversations, strict email privacy isolation,
                  contact requests, user blocking, and abuse reporting.
                </p>
              </div>
            </div>
          </section>
        </main>
      ) : (
        <main className="flex-1 flex items-center justify-center p-6 bg-slate-50/70 dark:bg-slate-950">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {mode === 'login' && 'Sign in to Skylink'}
                {mode === 'signup' && 'Create your Skylink account'}
                {mode === 'forgot' && 'Reset your password'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {mode === 'login' && 'Connect with your contacts and active conversations.'}
                {mode === 'signup' && 'Get started with encrypted messaging and HD video calling.'}
                {mode === 'forgot' && 'Enter your email address to receive a password reset link.'}
              </p>
            </div>

            {mode !== 'forgot' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span className="text-xs text-slate-400">or with email</span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>
              </>
            )}

            {error && (
              <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {notice && (
              <div className="mb-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                {notice}
              </div>
            )}

            <form onSubmit={handleEmailAuth} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0078D4] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0078D4] focus:outline-none"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setError(null);
                          setNotice(null);
                        }}
                        className="text-xs font-medium text-[#0078D4] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0078D4] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#0078D4] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0263B0] transition-colors disabled:opacity-50"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Send Reset Link'}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
              {mode === 'login' && (
                <>
                  New to Skylink?{' '}
                  <button
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-medium text-[#0078D4] hover:underline"
                  >
                    Create an account
                  </button>
                </>
              )}
              {mode === 'signup' && (
                <>
                  Already have an account?{' '}
                  <button
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-medium text-[#0078D4] hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
              {mode === 'forgot' && (
                <button
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className="font-medium text-[#0078D4] hover:underline"
                >
                  Back to sign in
                </button>
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
