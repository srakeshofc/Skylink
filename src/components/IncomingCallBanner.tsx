import { Phone, PhoneOff, Video } from 'lucide-react';
import type { IncomingCallPayload } from '../types/skylink';
import { UserAvatar } from './BrandMark';

interface IncomingCallBannerProps {
  call: IncomingCallPayload;
  onAccept: () => void;
  onReject: () => void;
}

export function IncomingCallBanner({ call, onAccept, onReject }: IncomingCallBannerProps) {
  return (
    <div className="fixed top-5 right-5 z-50 w-80 sm:w-96 rounded-2xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 p-4 shadow-2xl">
      <div className="flex items-center gap-3.5">
        <UserAvatar name={call.callerName} photoURL={call.callerPhoto} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-[#0078D4] dark:text-sky-400">
            Incoming {call.type === 'audio' ? 'Audio Call' : call.type === 'group' ? 'Group Conference' : 'HD Video Call'}
          </div>
          <div className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
            {call.callerName}
          </div>
          {call.conversationName && (
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {call.conversationName}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2.5">
        <button
          onClick={onReject}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950 transition-colors"
        >
          <PhoneOff className="h-4 w-4" />
          Decline
        </button>
        <button
          onClick={onAccept}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
        >
          {call.type === 'audio' ? <Phone className="h-4 w-4" /> : <Video className="h-4 w-4" />}
          Accept
        </button>
      </div>
    </div>
  );
}
