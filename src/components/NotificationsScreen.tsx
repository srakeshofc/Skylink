import { Bell, CheckCheck, MessageSquare, PhoneMissed, Trash2, UserPlus, Users } from 'lucide-react';
import type { NotificationItem } from '../types/skylink';
import { UserAvatar } from './BrandMark';

interface NotificationsScreenProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigateFromNotification: (item: NotificationItem) => void;
}

export function NotificationsScreen({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onNavigateFromNotification,
}: NotificationsScreenProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const iconForType = (type: NotificationItem['type']) => {
    switch (type) {
      case 'missed_call':
      case 'call':
        return <PhoneMissed className="h-4 w-4 text-red-500" />;
      case 'contact_request':
        return <UserPlus className="h-4 w-4 text-[#0078D4]" />;
      case 'group_invite':
        return <Users className="h-4 w-4 text-emerald-600" />;
      default:
        return <MessageSquare className="h-4 w-4 text-[#0078D4]" />;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950 p-6 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Notifications
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Stay updated on incoming requests, group invitations, missed calls, and messages.
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <CheckCheck className="h-4 w-4 text-[#0078D4]" />
              Mark all read ({unreadCount})
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {notifications.length === 0 ? (
            <div className="py-16 text-center">
              <Bell className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                You are all caught up
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                New contact requests, group invitations, and missed call alerts appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-4 px-5 py-4 transition-colors ${
                    n.isRead ? 'bg-transparent' : 'bg-sky-50/50 dark:bg-sky-950/20'
                  }`}
                >
                  <button
                    onClick={async () => {
                      if (!n.isRead) await onMarkRead(n.id);
                      onNavigateFromNotification(n);
                    }}
                    className="flex items-start gap-3.5 min-w-0 flex-1 text-left"
                  >
                    <UserAvatar name={n.actorName} photoURL={n.actorPhoto} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {iconForType(n.type)}
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {n.title}
                        </span>
                        {!n.isRead && (
                          <span className="text-[11px] font-semibold text-[#0078D4]">New</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {n.body}
                      </p>
                      <span className="mt-1 inline-block text-[11px] text-slate-400 font-mono-tabular">
                        {n.createdAt?.toDate ? n.createdAt.toDate().toLocaleString() : ''}
                      </span>
                    </div>
                  </button>

                  <button
                    onClick={() => onDelete(n.id)}
                    title="Dismiss notification"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
