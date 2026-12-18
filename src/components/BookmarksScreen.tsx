import { Bookmark, ExternalLink, Trash2 } from 'lucide-react';
import type { BookmarkRecord } from '../types/skylink';

interface BookmarksScreenProps {
  bookmarks: BookmarkRecord[];
  onOpenConversation: (convId: string) => void;
  onRemoveBookmark: (messageId: string) => Promise<void>;
}

export function BookmarksScreen({
  bookmarks,
  onOpenConversation,
  onRemoveBookmark,
}: BookmarksScreenProps) {
  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950 p-6 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Bookmarked Messages
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Important messages and shared resources you saved for quick access.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {bookmarks.length === 0 ? (
            <div className="py-16 text-center">
              <Bookmark className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                No bookmarked messages yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Hover over any message in a chat and click the Bookmark icon to save it here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {bookmarks.map((b) => (
                <div
                  key={b.id}
                  className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {b.senderName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{b.conversationName}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-200 break-words">
                      {b.text}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onOpenConversation(b.conversationId)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Chat
                    </button>
                    <button
                      onClick={() => onRemoveBookmark(b.messageId)}
                      title="Remove bookmark"
                      className="rounded-xl p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
