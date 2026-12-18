import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Users, Video } from 'lucide-react';
import type { CallLog, UserPublic } from '../types/skylink';
import { UserAvatar } from './BrandMark';

interface CallsHistoryScreenProps {
  me: UserPublic;
  callLogs: CallLog[];
  userCache: Record<string, UserPublic>;
  onCallBack: (log: CallLog) => void;
}

function formatDuration(sec: number): string {
  if (!sec) return '0s';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function CallsHistoryScreen({
  me,
  callLogs,
  userCache,
  onCallBack,
}: CallsHistoryScreenProps) {
  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950 p-6 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Call History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Review recent audio calls, HD video meetings, and missed call notifications.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {callLogs.length === 0 ? (
            <div className="py-16 text-center">
              <Phone className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                No call history yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Start a 1-on-1 audio call, HD video call, or group conference from any chat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {callLogs.map((log) => {
                const isOutgoing = log.callerId === me.uid;
                const otherUid = log.participantUids.find((id) => id !== me.uid);
                const otherUser = otherUid ? userCache[otherUid] : null;
                const title =
                  log.type === 'group'
                    ? `Group Conference (${log.participantUids.length})`
                    : isOutgoing
                      ? otherUser?.displayName || 'Call Recipient'
                      : log.callerName;
                const photo = isOutgoing ? otherUser?.photoURL : log.callerPhoto;
                const isMissed = log.status === 'missed' || log.status === 'declined';

                return (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <UserAvatar
                        name={title}
                        photoURL={photo}
                        isGroup={log.type === 'group'}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-semibold truncate ${
                              isMissed && !isOutgoing
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {title}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          {isMissed && !isOutgoing ? (
                            <PhoneMissed className="h-3.5 w-3.5 text-red-500" />
                          ) : isOutgoing ? (
                            <PhoneOutgoing className="h-3.5 w-3.5 text-[#0078D4]" />
                          ) : (
                            <PhoneIncoming className="h-3.5 w-3.5 text-emerald-500" />
                          )}
                          <span className="capitalize">
                            {log.status} · {log.type}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {formatDuration(log.durationSeconds)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {log.startedAt?.toDate
                              ? log.startedAt.toDate().toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => onCallBack(log)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                    >
                      {log.type === 'audio' ? (
                        <Phone className="h-3.5 w-3.5 text-[#0078D4]" />
                      ) : log.type === 'group' ? (
                        <Users className="h-3.5 w-3.5 text-[#0078D4]" />
                      ) : (
                        <Video className="h-3.5 w-3.5 text-[#0078D4]" />
                      )}
                      Call Again
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
