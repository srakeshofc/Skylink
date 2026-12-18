import type { PresenceStatus } from '../types/skylink';

export function SkylinkLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="#0078D4" />
      <path
        d="M12.5 21.5C12.5 16.8056 16.3056 13 21 13H24.5C26.433 13 28 14.567 28 16.5C28 18.433 26.433 20 24.5 20H16.5C14.8431 20 13.5 21.3431 13.5 23C13.5 24.6569 14.8431 26 16.5 26H20C24.1421 26 27.5 22.6421 27.5 18.5"
        stroke="white"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="28" cy="27.5" r="2.5" fill="#7DD3FC" />
    </svg>
  );
}

export const STATUS_META: Record<
  PresenceStatus,
  { label: string; colorClass: string; textClass: string }
> = {
  online: {
    label: 'Online',
    colorClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  busy: {
    label: 'Busy',
    colorClass: 'bg-amber-500',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  dnd: {
    label: 'Do Not Disturb',
    colorClass: 'bg-red-500',
    textClass: 'text-red-600 dark:text-red-400',
  },
  offline: {
    label: 'Offline',
    colorClass: 'bg-slate-400',
    textClass: 'text-slate-500 dark:text-slate-400',
  },
};

export function UserAvatar({
  name,
  photoURL,
  status,
  size = 'md',
  isGroup = false,
}: {
  name: string;
  photoURL?: string;
  status?: PresenceStatus;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
}) {
  const sizeMap = {
    xs: 'h-7 w-7 text-xs',
    sm: 'h-9 w-9 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-12 w-12 text-base',
    xl: 'h-16 w-16 text-xl',
  };
  const dotMap = {
    xs: 'h-2 w-2',
    sm: 'h-2.5 w-2.5',
    md: 'h-2.5 w-2.5',
    lg: 'h-3 w-3',
    xl: 'h-3.5 w-3.5',
  };

  const initials = (name || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${sizeMap[size]}`}>
      {photoURL ? (
        <img
          src={photoURL}
          alt={name}
          referrerPolicy="no-referrer"
          className={`${sizeMap[size]} rounded-full object-cover border border-slate-200 dark:border-slate-700`}
        />
      ) : (
        <div
          className={`${sizeMap[size]} flex items-center justify-center rounded-full font-semibold ${
            isGroup
              ? 'bg-sky-100 text-[#0078D4] dark:bg-sky-950 dark:text-sky-300'
              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
          }`}
        >
          {initials}
        </div>
      )}
      {status && !isGroup && (
        <span
          title={STATUS_META[status].label}
          className={`absolute -bottom-0.5 -right-0.5 ${dotMap[size]} rounded-full ring-2 ring-white dark:ring-slate-900 ${STATUS_META[status].colorClass}`}
        />
      )}
    </div>
  );
}
