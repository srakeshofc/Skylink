import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  CheckCheck,
  ChevronLeft,
  Download,
  FileText,
  Forward,
  Info,
  Lock,
  Mic,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  BookmarkRecord,
  ChatMessage,
  Conversation,
  ConversationMember,
  MessageType,
  UserPublic,
} from '../types/skylink';
import { STATUS_META, UserAvatar } from './BrandMark';
import { GIF_CARDS, RichPickerPopover, STICKER_PACK } from './RichPickerPopover';
import { uploadFileAuthenticated } from '../lib/firebase';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '🔥', '👀'];

interface ChatViewportProps {
  conversation: Conversation;
  me: UserPublic;
  partner: UserPublic | null;
  members: ConversationMember[];
  messages: ChatMessage[];
  typingUsers: string[];
  bookmarks: BookmarkRecord[];
  allConversations: Conversation[];
  userCache: Record<string, UserPublic>;
  isBlocked: boolean;
  e2eeActive: boolean;
  infoOpen: boolean;
  onBackMobile: () => void;
  onToggleInfo: () => void;
  onStartAudioCall: () => void;
  onStartVideoCall: () => void;
  onSendMessage: (payload: {
    type: MessageType;
    text: string;
    mediaUrl?: string;
    mediaName?: string;
    mediaSize?: number;
    mediaMime?: string;
    replyToId?: string;
    replyToText?: string;
    replyToSender?: string;
    forwardedFrom?: string;
    targetConvId?: string;
  }) => Promise<void>;
  onEditMessage: (msgId: string, newText: string) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onTogglePin: (msgId: string, currentPinned: boolean) => Promise<void>;
  onToggleReaction: (msg: ChatMessage, emoji: string) => Promise<void>;
  onToggleBookmark: (msg: ChatMessage, resolvedText: string) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
}

function formatTime(ts?: { toDate?: () => Date }): string {
  if (!ts?.toDate) return '';
  return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ChatViewport({
  conversation,
  me,
  partner,
  members,
  messages,
  typingUsers,
  bookmarks,
  allConversations,
  userCache,
  isBlocked,
  e2eeActive,
  infoOpen,
  onBackMobile,
  onToggleInfo,
  onStartAudioCall,
  onStartVideoCall,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onTogglePin,
  onToggleReaction,
  onToggleBookmark,
  onTypingChange,
}: ChatViewportProps) {
  const [draft, setDraft] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation.id]);

  useEffect(() => {
    setReplyTarget(null);
    setEditingMsg(null);
    setSearchQuery('');
    setShowSearch(false);
    setShowPicker(false);
  }, [conversation.id]);

  const bookmarkedIds = new Set(bookmarks.map((b) => b.messageId));
  const pinnedMsgs = messages.filter((m) => !m.isDeleted && m.isPinned);

  const visibleMessages = searchQuery.trim()
    ? messages.filter((m) => {
        const text = (m.decryptedText || m.text || m.mediaName || '').toLowerCase();
        return (
          text.includes(searchQuery.toLowerCase()) ||
          m.senderName.toLowerCase().includes(searchQuery.toLowerCase())
        );
      })
    : messages;

  const handleDraftChange = (val: string) => {
    setDraft(val);
    onTypingChange(true);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 1800);
  };

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    setErrorBanner(null);

    if (editingMsg) {
      try {
        await onEditMessage(editingMsg.id, trimmed);
        setEditingMsg(null);
        setDraft('');
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to update message.');
      }
      return;
    }

    setDraft('');
    onTypingChange(false);
    try {
      await onSendMessage({
        type: 'text',
        text: trimmed,
        replyToId: replyTarget?.id || '',
        replyToText: (replyTarget?.decryptedText || replyTarget?.text || replyTarget?.mediaName || '').slice(0, 200),
        replyToSender: replyTarget?.senderName || '',
      });
      setReplyTarget(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send message.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    setErrorBanner(null);
    try {
      const uploaded = await uploadFileAuthenticated(file);
      let msgType: MessageType = 'file';
      if (uploaded.mime.startsWith('image/')) msgType = 'image';
      else if (uploaded.mime.startsWith('video/')) msgType = 'video';
      else if (uploaded.mime.startsWith('audio/')) msgType = 'audio';

      await onSendMessage({
        type: msgType,
        text: uploaded.name,
        mediaUrl: uploaded.url,
        mediaName: uploaded.name,
        mediaSize: uploaded.size,
        mediaMime: uploaded.mime,
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: 'audio/webm' });
        setUploading(true);
        try {
          const uploaded = await uploadFileAuthenticated(file);
          await onSendMessage({
            type: 'audio',
            text: 'Voice note',
            mediaUrl: uploaded.url,
            mediaName: uploaded.name,
            mediaSize: uploaded.size,
            mediaMime: uploaded.mime,
          });
        } catch (err) {
          setErrorBanner(err instanceof Error ? err.message : 'Could not send voice note.');
        } finally {
          setUploading(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorBanner('Microphone access is needed to record voice notes.');
    }
  };

  const headerTitle =
    conversation.type === 'group' ? conversation.name : partner?.displayName || 'Conversation';
  const headerSubtitle =
    typingUsers.length > 0
      ? `${typingUsers.join(', ')} typing...`
      : conversation.type === 'group'
        ? `${members.length} members`
        : partner
          ? STATUS_META[partner.status]?.label || 'Offline'
          : '';

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-950 min-w-0">
      {/* Chat Header */}
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 bg-white dark:bg-slate-950">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBackMobile}
            aria-label="Back to conversations"
            className="md:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <UserAvatar
            name={headerTitle}
            photoURL={conversation.type === 'group' ? conversation.photoURL : partner?.photoURL}
            status={conversation.type === 'direct' ? partner?.status : undefined}
            isGroup={conversation.type === 'group'}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {headerTitle}
              </h2>
              {e2eeActive && (
                <span
                  title="End-to-end encrypted"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0"
                >
                  <Lock className="h-3 w-3" />
                  <span className="hidden sm:inline">Encrypted</span>
                </span>
              )}
            </div>
            <p
              className={`text-xs truncate ${
                typingUsers.length > 0
                  ? 'text-[#0078D4] dark:text-sky-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {headerSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowSearch(!showSearch)}
            title="Search messages"
            className={`rounded-xl p-2 transition-colors ${
              showSearch
                ? 'bg-sky-50 text-[#0078D4] dark:bg-sky-950/60 dark:text-sky-300'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            onClick={onStartAudioCall}
            disabled={isBlocked}
            title="Start audio call"
            className="rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
          >
            <Phone className="h-4 w-4" />
          </button>
          <button
            onClick={onStartVideoCall}
            disabled={isBlocked}
            title="Start video call"
            className="rounded-xl bg-[#0078D4] px-3 py-2 text-xs font-medium text-white hover:bg-[#0263B0] transition-colors inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Video className="h-4 w-4" />
            <span className="hidden sm:inline">Video Call</span>
          </button>
          <button
            onClick={onToggleInfo}
            title="Conversation info & media"
            className={`rounded-xl p-2 transition-colors ${
              infoOpen
                ? 'bg-sky-50 text-[#0078D4] dark:bg-sky-950/60 dark:text-sky-300'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Search Strip */}
      {showSearch && (
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-6 py-2.5">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this conversation..."
            autoFocus
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          {searchQuery && (
            <span className="text-xs text-slate-500 font-mono-tabular">
              {visibleMessages.length} found
            </span>
          )}
          <button
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pinned Banner */}
      {pinnedMsgs.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/30 px-6 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="h-3.5 w-3.5 shrink-0 text-[#0078D4]" />
            <span className="font-semibold text-slate-800 dark:text-slate-200 shrink-0">
              Pinned:
            </span>
            <span className="truncate text-slate-600 dark:text-slate-300">
              {pinnedMsgs[pinnedMsgs.length - 1].decryptedText ||
                pinnedMsgs[pinnedMsgs.length - 1].text}
            </span>
          </div>
          <button
            onClick={onToggleInfo}
            className="text-[#0078D4] font-medium hover:underline shrink-0"
          >
            View all ({pinnedMsgs.length})
          </button>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <div className="h-12 w-12 rounded-2xl bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-[#0078D4] mb-3">
              <Smile className="h-6 w-6" />
            </div>
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {searchQuery ? 'No matching messages' : `Say hello to ${headerTitle}`}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              {searchQuery
                ? 'Try a different keyword or clear your search filter.'
                : 'Send a message, share a file, or start an HD audio or video call.'}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            if (msg.type === 'system' || msg.type === 'call') {
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 px-3 py-1 rounded-lg">
                    {msg.decryptedText || msg.text} · {formatTime(msg.createdAt)}
                  </span>
                </div>
              );
            }

            const isMine = msg.senderId === me.uid;
            const resolvedText = msg.decryptedText ?? msg.text;
            const reactionsMap = msg.reactions || {};
            const groupedReactions: Record<string, number> = {};
            Object.values(reactionsMap).forEach((emoji) => {
              groupedReactions[emoji] = (groupedReactions[emoji] || 0) + 1;
            });
            const readCount = Object.keys(msg.readBy || {}).filter((id) => id !== msg.senderId).length;
            const isBookmarked = bookmarkedIds.has(msg.id);

            const stickerItem =
              msg.type === 'sticker' ? STICKER_PACK.find((s) => s.id === msg.mediaName) : null;
            const gifItem =
              msg.type === 'gif' ? GIF_CARDS.find((g) => g.id === msg.mediaName) : null;

            return (
              <div
                key={msg.id}
                className={`group flex items-end gap-2.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {!isMine && (
                  <UserAvatar
                    name={msg.senderName}
                    photoURL={msg.senderPhoto}
                    size="xs"
                  />
                )}

                <div className={`flex flex-col max-w-[78%] sm:max-w-[65%] ${isMine ? 'items-end' : 'items-start'}`}>
                  {!isMine && conversation.type === 'group' && (
                    <span className="mb-1 ml-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {msg.senderName}
                    </span>
                  )}

                  <div className="relative flex items-center gap-1.5">
                    {/* Action Menu */}
                    <div
                      className={`opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-sm ${
                        isMine ? 'order-first' : 'order-last'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setActiveReactionMsgId(activeReactionMsgId === msg.id ? null : msg.id)
                        }
                        title="React"
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Smile className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(msg)}
                        title="Reply"
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setForwardMsg(msg)}
                        title="Forward"
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Forward className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePin(msg.id, msg.isPinned)}
                        title={msg.isPinned ? 'Unpin' : 'Pin'}
                        className={`rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                          msg.isPinned ? 'text-[#0078D4]' : 'text-slate-500'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(msg, resolvedText)}
                        title={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
                        className={`rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                          isBookmarked ? 'text-amber-500' : 'text-slate-500'
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                      {isMine && !msg.isDeleted && msg.type === 'text' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsg(msg);
                            setDraft(resolvedText);
                          }}
                          title="Edit"
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isMine && !msg.isDeleted && (
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id)}
                          title="Delete"
                          className="rounded-lg p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Message Bubble */}
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        msg.isDeleted
                          ? 'border border-slate-200 dark:border-slate-800 bg-transparent italic text-slate-400'
                          : msg.type === 'sticker' || msg.type === 'gif'
                            ? 'p-1 bg-transparent'
                            : isMine
                              ? 'bg-[#0078D4] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {msg.forwardedFrom && !msg.isDeleted && (
                        <div className="mb-1 text-[11px] opacity-80 flex items-center gap-1">
                          <Forward className="h-3 w-3" />
                          Forwarded from {msg.forwardedFrom}
                        </div>
                      )}

                      {msg.replyToId && !msg.isDeleted && (
                        <div
                          className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                            isMine
                              ? 'bg-white/15 text-white/95'
                              : 'bg-white dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
                          }`}
                        >
                          <div className="font-semibold">{msg.replyToSender}</div>
                          <div className="truncate opacity-85">{msg.replyToText}</div>
                        </div>
                      )}

                      {msg.isDeleted ? (
                        <span>This message was deleted.</span>
                      ) : msg.type === 'sticker' && stickerItem ? (
                        <div
                          className={`flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 px-6 py-4 ${stickerItem.bg}`}
                        >
                          <span className="text-4xl">{stickerItem.glyph}</span>
                          <span className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {stickerItem.label}
                          </span>
                        </div>
                      ) : msg.type === 'gif' && gifItem ? (
                        <div
                          className={`w-48 rounded-2xl bg-gradient-to-br ${gifItem.gradient} p-4 text-white shadow-sm`}
                        >
                          <span className="text-3xl inline-block animate-bounce">{gifItem.emoji}</span>
                          <div className="mt-2 font-display text-sm font-bold">{gifItem.title}</div>
                          <div className="text-xs text-white/80">{gifItem.subtitle}</div>
                        </div>
                      ) : msg.type === 'image' ? (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(msg.mediaUrl)}
                          className="block overflow-hidden rounded-xl"
                        >
                          <img
                            src={msg.mediaUrl}
                            alt={msg.mediaName}
                            className="max-h-72 rounded-xl object-cover"
                          />
                        </button>
                      ) : msg.type === 'video' ? (
                        <video
                          src={msg.mediaUrl}
                          controls
                          className="max-h-72 rounded-xl bg-black"
                        />
                      ) : msg.type === 'audio' ? (
                        <div className="space-y-1">
                          <audio src={msg.mediaUrl} controls className="max-w-[240px] h-9" />
                          <div className="text-[11px] opacity-80">{msg.mediaName}</div>
                        </div>
                      ) : msg.type === 'file' ? (
                        <a
                          href={msg.mediaUrl}
                          download={msg.mediaName}
                          className="flex items-center gap-3 min-w-[200px]"
                        >
                          <div
                            className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                              isMine ? 'bg-white/20' : 'bg-sky-100 dark:bg-sky-950 text-[#0078D4]'
                            }`}
                          >
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold truncate">{msg.mediaName}</div>
                            <div className="text-[11px] opacity-75 font-mono-tabular">
                              {formatBytes(msg.mediaSize)}
                            </div>
                          </div>
                          <Download className="h-4 w-4 shrink-0 opacity-80" />
                        </a>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{resolvedText}</p>
                      )}
                    </div>
                  </div>

                  {/* Quick Reaction Selector */}
                  {activeReactionMsgId === msg.id && (
                    <div className="mt-1 flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 shadow-md">
                      {QUICK_REACTIONS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            onToggleReaction(msg, em);
                            setActiveReactionMsgId(null);
                          }}
                          className="rounded-md p-1 text-base hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Reactions Display */}
                  {Object.keys(groupedReactions).length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {Object.entries(groupedReactions).map(([em, count]) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => onToggleReaction(msg, em)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs ${
                            reactionsMap[me.uid] === em
                              ? 'border-[#0078D4] bg-sky-50 dark:bg-sky-950/60 text-[#0078D4]'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span>{em}</span>
                          <span className="font-mono-tabular text-[11px]">{count}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Timestamp & Read Receipts */}
                  <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-slate-400 font-mono-tabular">
                    {msg.isEncrypted && <Lock className="h-2.5 w-2.5 text-emerald-500" />}
                    {msg.isEdited && <span>Edited ·</span>}
                    {msg.isPinned && <span>Pinned ·</span>}
                    <span>{formatTime(msg.createdAt)}</span>
                    {isMine && !msg.isDeleted && (
                      <span title={readCount > 0 ? 'Read' : 'Delivered'}>
                        {readCount > 0 ? (
                          <CheckCheck className="h-3.5 w-3.5 text-[#0078D4]" />
                        ) : (
                          <Check className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 sm:px-6 py-3">
        {errorBanner && (
          <div className="mb-2 flex items-center justify-between rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs text-red-700 dark:text-red-300">
            <span>{errorBanner}</span>
            <button onClick={() => setErrorBanner(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {(replyTarget || editingMsg) && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-[#0078D4]">
                {editingMsg ? 'Editing message' : `Replying to ${replyTarget?.senderName}`}
              </div>
              <div className="truncate text-slate-500 dark:text-slate-400">
                {editingMsg
                  ? editingMsg.decryptedText || editingMsg.text
                  : replyTarget?.decryptedText || replyTarget?.text || replyTarget?.mediaName}
              </div>
            </div>
            <button
              onClick={() => {
                setReplyTarget(null);
                setEditingMsg(null);
                if (editingMsg) setDraft('');
              }}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {isBlocked ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-center text-xs text-slate-500">
            You blocked this contact. Unblock them in Contact Info to send messages.
          </div>
        ) : (
          <form onSubmit={handleSubmitText} className="relative flex items-center gap-2">
            {showPicker && (
              <div className="absolute bottom-14 left-0 z-30">
                <RichPickerPopover
                  onSelectEmoji={(em) => setDraft((prev) => prev + em)}
                  onSelectSticker={async (id, label) => {
                    setShowPicker(false);
                    await onSendMessage({
                      type: 'sticker',
                      text: label,
                      mediaName: id,
                    });
                  }}
                  onSelectGif={async (id, title) => {
                    setShowPicker(false);
                    await onSendMessage({
                      type: 'gif',
                      text: title,
                      mediaName: id,
                    });
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowPicker(!showPicker)}
              title="Emoji, Stickers & GIFs"
              className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Smile className="h-5 w-5" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              title="Attach image, video, audio, or document"
              className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <Paperclip className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={toggleVoiceRecording}
              title={recording ? 'Stop and send voice note' : 'Record voice note'}
              className={`rounded-xl p-2.5 transition-colors ${
                recording
                  ? 'bg-red-500 text-white'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
            </button>

            <input
              type="text"
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              placeholder={
                uploading
                  ? 'Uploading attachment...'
                  : recording
                    ? 'Recording voice note... click stop to send'
                    : e2eeActive
                      ? 'Send an encrypted message...'
                      : 'Type a message...'
              }
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0078D4] focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!draft.trim() || uploading}
              aria-label="Send message"
              className="rounded-xl bg-[#0078D4] px-4 py-2.5 text-white hover:bg-[#0263B0] transition-colors disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}
      </footer>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
        >
          <img
            src={lightboxUrl}
            alt="Attachment preview"
            className="max-h-[90vh] max-w-[90vw] rounded-xl object-contain"
          />
        </div>
      )}

      {/* Forward Message Modal */}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Forward Message
              </h3>
              <button
                onClick={() => setForwardMsg(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto space-y-1.5">
              {allConversations.map((c) => {
                const otherUid = c.participantUids.find((id) => id !== me.uid);
                const otherUser = otherUid ? userCache[otherUid] : null;
                const label = c.type === 'group' ? c.name : otherUser?.displayName || 'Direct Chat';
                return (
                  <button
                    key={c.id}
                    onClick={async () => {
                      await onSendMessage({
                        type: forwardMsg.type === 'text' ? 'text' : forwardMsg.type,
                        text: forwardMsg.decryptedText || forwardMsg.text,
                        mediaUrl: forwardMsg.mediaUrl,
                        mediaName: forwardMsg.mediaName,
                        mediaSize: forwardMsg.mediaSize,
                        mediaMime: forwardMsg.mediaMime,
                        forwardedFrom: forwardMsg.senderName,
                        targetConvId: c.id,
                      });
                      setForwardMsg(null);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <UserAvatar
                      name={label}
                      photoURL={c.type === 'group' ? c.photoURL : otherUser?.photoURL}
                      isGroup={c.type === 'group'}
                      size="sm"
                    />
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
