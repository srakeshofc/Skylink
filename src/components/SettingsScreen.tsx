import { useState } from 'react';
import {
  BellRing,
  Camera,
  Check,
  Lock,
  LogOut,
  Moon,
  Shield,
  Sun,
  UserX,
} from 'lucide-react';
import type { PresenceStatus, ThemeMode, UserPrivate, UserPublic } from '../types/skylink';
import { STATUS_META, UserAvatar } from './BrandMark';
import { uploadFileAuthenticated } from '../lib/firebase';

interface SettingsScreenProps {
  me: UserPublic;
  privateSettings: UserPrivate;
  blockedUids: Set<string>;
  userCache: Record<string, UserPublic>;
  theme: ThemeMode;
  onUpdateProfile: (updates: {
    displayName: string;
    username: string;
    bio: string;
    photoURL: string;
    status: PresenceStatus;
  }) => Promise<void>;
  onUpdatePrivacy: (updates: Partial<UserPrivate>) => Promise<void>;
  onToggleTheme: () => void;
  onUnblock: (uid: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsScreen({
  me,
  privateSettings,
  blockedUids,
  userCache,
  theme,
  onUpdateProfile,
  onUpdatePrivacy,
  onToggleTheme,
  onUnblock,
  onSignOut,
}: SettingsScreenProps) {
  const [displayName, setDisplayName] = useState(me.displayName);
  const [username, setUsername] = useState(me.username);
  const [bio, setBio] = useState(me.bio);
  const [photoURL, setPhotoURL] = useState(me.photoURL);
  const [status, setStatus] = useState<PresenceStatus>(me.status);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFileAuthenticated(file);
      setPhotoURL(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 1) {
      setError('Display name cannot be empty.');
      return;
    }
    if (!/^[a-z0-9_.]{2,40}$/.test(username.toLowerCase())) {
      setError('Username must be 2–40 lowercase letters, numbers, underscores, or dots.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      await onUpdateProfile({
        displayName: displayName.trim(),
        username: username.toLowerCase(),
        bio: bio.trim(),
        photoURL,
        status,
      });
      setSavedNotice('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const requestPushPermission = async () => {
    if (!('Notification' in window)) {
      setError('Browser notifications are not supported in this environment.');
      return;
    }
    const perm = await Notification.requestPermission();
    await onUpdatePrivacy({ pushNotificationsEnabled: perm === 'granted' });
    setSavedNotice(
      perm === 'granted'
        ? 'Desktop push notifications enabled.'
        : 'Notification permission was not granted.',
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950 p-6 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Profile & Account Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your public identity, presence status, end-to-end encryption, and privacy controls.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {savedNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
            <Check className="h-4 w-4" />
            {savedNotice}
          </div>
        )}

        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center gap-5">
            <div className="relative">
              <UserAvatar name={displayName} photoURL={photoURL} status={status} size="xl" />
              <label className="absolute -bottom-1 -right-1 cursor-pointer flex h-7 w-7 items-center justify-center rounded-full bg-[#0078D4] text-white shadow-sm hover:bg-[#0263B0]">
                <Camera className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {me.displayName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {privateSettings.email}
              </div>
              {uploading && <p className="mt-1 text-xs text-[#0078D4]">Uploading photo...</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={40}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Bio & Status Message
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              maxLength={280}
              placeholder="Share what you are working on..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Presence Status
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['online', 'busy', 'dnd', 'offline'] as PresenceStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    status === st
                      ? 'border-[#0078D4] bg-sky-50 dark:bg-sky-950/50 text-[#0078D4] dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${STATUS_META[st].colorClass}`} />
                  {STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-xl bg-[#0078D4] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0263B0] transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        {/* Privacy, Security & Appearance */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#0078D4]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Privacy, Security & Preferences
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex items-center justify-between gap-4 py-3.5 first:pt-0">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                  <Lock className="h-3.5 w-3.5 text-emerald-500" />
                  End-to-End Encryption (ECDH + AES-GCM)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Encrypt 1-on-1 private message text locally before sending.
                </p>
              </div>
              <input
                type="checkbox"
                checked={privateSettings.e2eeEnabled}
                onChange={(e) => onUpdatePrivacy({ e2eeEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0078D4]"
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  Read Receipts
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Let contacts see when you have read their messages.
                </p>
              </div>
              <input
                type="checkbox"
                checked={privateSettings.readReceiptsEnabled}
                onChange={(e) => onUpdatePrivacy({ readReceiptsEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0078D4]"
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  Browser Push Notifications
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Receive desktop alerts for incoming calls and messages.
                </p>
              </div>
              <button
                type="button"
                onClick={requestPushPermission}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <BellRing className="h-3.5 w-3.5 text-[#0078D4]" />
                {privateSettings.pushNotificationsEnabled ? 'Enabled' : 'Enable Alerts'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 py-3.5 last:pb-0">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  Appearance Theme
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch between clean Light Mode and deep Slate Dark Mode.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
              </button>
            </div>
          </div>
        </section>

        {/* Blocked Users */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserX className="h-4 w-4 text-red-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Blocked Contacts ({blockedUids.size})
            </h2>
          </div>

          {blockedUids.size === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You have not blocked any users.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {Array.from(blockedUids).map((bUid) => {
                const u = userCache[bUid];
                return (
                  <div key={bUid} className="flex items-center justify-between py-2.5">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {u?.displayName || bUid}
                    </span>
                    <button
                      onClick={() => onUnblock(bUid)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Unblock
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Session Controls */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Account Session
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign out from this browser session.
            </p>
          </div>
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/50 px-4 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
