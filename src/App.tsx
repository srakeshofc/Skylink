import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  Bookmark,
  MessageSquare,
  Moon,
  Phone,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import { auth, logOut, testFirestoreConnection } from './lib/firebase';
import {
  decryptMessageText,
  encryptMessageText,
  getOrCreateIdentityKeyPair,
} from './lib/crypto';
import { connectSkylinkSocket, disconnectSkylinkSocket, getSkylinkSocket } from './lib/socket';
import {
  acceptContactRequest,
  addGroupMember,
  blockUser,
  bookmarkMessage,
  createCallLog,
  createGroupConversation,
  createNotification,
  createOrOpenDirectConversation,
  declineContactRequest,
  deleteNotification,
  editChatMessage,
  ensureUserProfile,
  getUserPublicProfile,
  markAllNotificationsRead,
  markMessageRead,
  markNotificationRead,
  removeBookmark,
  removeContact,
  removeGroupMember,
  sendChatMessage,
  sendContactRequest,
  setGroupMemberRole,
  softDeleteChatMessage,
  submitAbuseReport,
  subscribeBlockedUsers,
  subscribeBookmarks,
  subscribeCallLogs,
  subscribeContacts,
  subscribeConversationMembers,
  subscribeConversations,
  subscribeIncomingRequests,
  subscribeMessages,
  subscribeNotifications,
  subscribeOutgoingRequests,
  toggleFavoriteContact,
  toggleMessagePin,
  toggleMessageReaction,
  unblockUser,
  updateCallLogStatus,
  updateGroupDetails,
  updateMyPrivateSettings,
  updateMyPublicProfile,
} from './lib/firestoreService';
import type {
  AppSection,
  BookmarkRecord,
  CallLog,
  ChatMessage,
  ContactRecord,
  ContactRequest,
  Conversation,
  ConversationMember,
  IncomingCallPayload,
  MessageType,
  NotificationItem,
  PresenceStatus,
  ThemeMode,
  UserPrivate,
  UserPublic,
} from './types/skylink';
import { AuthScreen } from './components/AuthScreen';
import { SkylinkLogo, STATUS_META, UserAvatar } from './components/BrandMark';
import { ChatViewport } from './components/ChatViewport';
import { ChatInfoDrawer } from './components/ChatInfoDrawer';
import { CreateGroupModal } from './components/CreateGroupModal';
import { ContactsScreen } from './components/ContactsScreen';
import { CallsHistoryScreen } from './components/CallsHistoryScreen';
import { NotificationsScreen } from './components/NotificationsScreen';
import { BookmarksScreen } from './components/BookmarksScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { CallStage } from './components/CallStage';
import { IncomingCallBanner } from './components/IncomingCallBanner';

interface ToastNotice {
  id: string;
  convId: string;
  senderName: string;
  senderPhoto: string;
  preview: string;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [me, setMe] = useState<UserPublic | null>(null);
  const [privateSettings, setPrivateSettings] = useState<UserPrivate | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('skylink_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [section, setSection] = useState<AppSection>('chats');
  const [chatFilter, setChatFilter] = useState<'all' | 'direct' | 'group'>('all');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeMembers, setActiveMembers] = useState<ConversationMember[]>([]);
  const [rawMessages, setRawMessages] = useState<ChatMessage[]>([]);
  const [decryptedMessages, setDecryptedMessages] = useState<ChatMessage[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ContactRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ContactRequest[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [userCache, setUserCache] = useState<Record<string, UserPublic>>({});
  const [presenceMap, setPresenceMap] = useState<Record<string, string>>({});
  const [typingByConv, setTypingByConv] = useState<Record<string, Record<string, string>>>({});
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Active & incoming WebRTC calls
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(null);
  const [activeCall, setActiveCall] = useState<{
    callId: string;
    conversationId: string;
    title: string;
    type: 'audio' | 'video' | 'group';
    isHost: boolean;
    targetUids: string[];
  } | null>(null);

  const privateKeyRef = useRef<CryptoKey | null>(null);

  // Sync Tailwind v4 dark class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('skylink_theme', theme);
  }, [theme]);

  // Startup Firestore connectivity probe
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user || !user.emailVerified) {
        setMe(null);
        setPrivateSettings(null);
        disconnectSkylinkSocket();
        setAuthReady(true);
        return;
      }

      try {
        const keyPair = await getOrCreateIdentityKeyPair(user.uid);
        privateKeyRef.current = keyPair.privateKey;
        const { publicProfile, privateProfile } = await ensureUserProfile(user, keyPair.publicKeyStr);
        setMe(publicProfile);
        setPrivateSettings(privateProfile);
        if (privateProfile.theme) setTheme(privateProfile.theme);

        const socket = await connectSkylinkSocket(publicProfile.status);
        socket.on('presence:snapshot', (snap: Record<string, string>) => {
          setPresenceMap(snap);
        });
        socket.on('presence:update', ({ uid, status }: { uid: string; status: string }) => {
          setPresenceMap((prev) => ({ ...prev, [uid]: status }));
        });
        socket.on(
          'typing:update',
          ({
            convId,
            uid,
            displayName,
            isTyping,
          }: {
            convId: string;
            uid: string;
            displayName: string;
            isTyping: boolean;
          }) => {
            setTypingByConv((prev) => {
              const current = { ...(prev[convId] || {}) };
              if (isTyping) current[uid] = displayName;
              else delete current[uid];
              return { ...prev, [convId]: current };
            });
          },
        );
        socket.on('toast:message', (payload: Omit<ToastNotice, 'id'> & { senderId: string }) => {
          const toast: ToastNotice = {
            id: `${Date.now()}_${Math.random()}`,
            convId: payload.convId,
            senderName: payload.senderName,
            senderPhoto: payload.senderPhoto,
            preview: payload.preview,
          };
          setToasts((prev) => [...prev.slice(-2), toast]);
          window.setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== toast.id));
          }, 4500);

          if (
            document.hidden &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification(`${payload.senderName} on Skylink`, {
              body: payload.preview,
            });
          }
        });
        socket.on('call:incoming', (payload: IncomingCallPayload) => {
          setIncomingCall(payload);
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`Incoming ${payload.type} call`, {
              body: `${payload.callerName} is calling you on Skylink`,
            });
          }
        });
        socket.on('call:ended', ({ callId }: { callId: string }) => {
          setIncomingCall((prev) => (prev?.callId === callId ? null : prev));
        });
        socket.on('call:rejected', ({ callId }: { callId: string }) => {
          updateCallLogStatus(callId, 'declined', 0);
        });
      } catch (err) {
        console.error('Initialization failed:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Firestore data subscriptions when authenticated & verified
  useEffect(() => {
    if (!me?.uid) return;
    const uid = me.uid;
    const unsubs = [
      subscribeConversations(uid, setConversations),
      subscribeContacts(uid, setContacts),
      subscribeIncomingRequests(uid, setIncomingRequests),
      subscribeOutgoingRequests(uid, setOutgoingRequests),
      subscribeCallLogs(uid, setCallLogs),
      subscribeNotifications(uid, setNotifications),
      subscribeBookmarks(uid, setBookmarks),
      subscribeBlockedUsers(uid, setBlockedUids),
    ];
    return () => unsubs.forEach((u) => u());
  }, [me?.uid]);

  // Hydrate userCache for all participants in conversations, contacts, and callLogs
  const cacheRef = useRef(userCache);
  cacheRef.current = userCache;

  useEffect(() => {
    if (!me?.uid) return;
    const needed = new Set<string>();
    conversations.forEach((c) => c.participantUids.forEach((id) => needed.add(id)));
    contacts.forEach((c) => c.memberUids.forEach((id) => needed.add(id)));
    callLogs.forEach((l) => l.participantUids.forEach((id) => needed.add(id)));
    needed.delete(me.uid);

    const missing = Array.from(needed).filter((id) => !cacheRef.current[id]);
    if (missing.length === 0) return;

    Promise.all(missing.map((id) => getUserPublicProfile(id))).then((profiles) => {
      setUserCache((prev) => {
        const next = { ...prev };
        profiles.forEach((p) => {
          if (p) next[p.uid] = p;
        });
        return next;
      });
    });
  }, [me?.uid, conversations, contacts, callLogs]);

  // Subscribe to active conversation members & messages + join Socket.IO room
  useEffect(() => {
    if (!activeConvId) {
      setActiveMembers([]);
      setRawMessages([]);
      return;
    }
    const socket = getSkylinkSocket();
    socket?.emit('conv:join', activeConvId);
    const u1 = subscribeConversationMembers(activeConvId, setActiveMembers);
    const u2 = subscribeMessages(activeConvId, setRawMessages);
    return () => {
      socket?.emit('conv:leave', activeConvId);
      u1();
      u2();
    };
  }, [activeConvId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId],
  );

  const activePartner = useMemo(() => {
    if (!activeConversation || !me || activeConversation.type !== 'direct') return null;
    const partnerUid = activeConversation.participantUids.find((id) => id !== me.uid);
    if (!partnerUid) return null;
    const cached = userCache[partnerUid];
    if (!cached) return null;
    const liveStatus = (presenceMap[partnerUid] as PresenceStatus) || cached.status;
    return { ...cached, status: liveStatus };
  }, [activeConversation, me, userCache, presenceMap]);

  // Decrypt E2EE messages and mark incoming messages read
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const privKey = privateKeyRef.current;
      const partnerPub = activePartner?.publicKey;

      const resolved = await Promise.all(
        rawMessages.map(async (m) => {
          if (m.isEncrypted && m.iv && privKey && partnerPub && !m.isDeleted) {
            const plain = await decryptMessageText(m.text, m.iv, privKey, partnerPub);
            return { ...m, decryptedText: plain };
          }
          return { ...m, decryptedText: m.text };
        }),
      );

      if (!cancelled) {
        setDecryptedMessages(resolved);
      }

      if (me && activeConvId && privateSettings?.readReceiptsEnabled !== false) {
        rawMessages.forEach((m) => {
          if (m.senderId !== me.uid && (!m.readBy || !m.readBy[me.uid])) {
            markMessageRead(activeConvId, m, me.uid);
          }
        });
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [rawMessages, activePartner?.publicKey, me, activeConvId, privateSettings?.readReceiptsEnabled]);

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (me) {
      await updateMyPrivateSettings(me.uid, { theme: next });
      setPrivateSettings((prev) => (prev ? { ...prev, theme: next } : prev));
    }
  }, [theme, me]);

  const handleStatusChange = async (nextStatus: PresenceStatus) => {
    if (!me) return;
    setMe({ ...me, status: nextStatus });
    getSkylinkSocket()?.emit('presence:set', nextStatus);
    await updateMyPublicProfile(me.uid, { status: nextStatus });
  };

  const handleStartCall = async (
    conv: Conversation,
    type: 'audio' | 'video' | 'group',
  ) => {
    if (!me) return;
    const callId = `call_${crypto.randomUUID().slice(0, 14)}`;
    const targetUids = conv.participantUids.filter((id) => id !== me.uid);
    const partnerUid = targetUids[0];
    const partner = partnerUid ? userCache[partnerUid] : null;
    const title = conv.type === 'group' ? conv.name : partner?.displayName || 'Skylink Call';

    await createCallLog({
      callId,
      conversationId: conv.id,
      caller: me,
      participantUids: conv.participantUids,
      type: conv.type === 'group' ? 'group' : type,
    });

    getSkylinkSocket()?.emit('call:initiate', {
      callId,
      conversationId: conv.id,
      conversationName: title,
      targetUids,
      type: conv.type === 'group' ? 'group' : type,
      callerName: me.displayName,
      callerPhoto: me.photoURL,
    });

    setActiveCall({
      callId,
      conversationId: conv.id,
      title,
      type: conv.type === 'group' ? 'group' : type,
      isHost: true,
      targetUids,
    });
  };

  const handleEndCall = async (durationSeconds: number) => {
    if (!activeCall) return;
    const { callId, targetUids, isHost } = activeCall;
    setActiveCall(null);
    if (isHost) {
      getSkylinkSocket()?.emit('call:end-all', { callId, targetUids });
    } else {
      getSkylinkSocket()?.emit('call:leave', { callId, targetUids });
    }
    await updateCallLogStatus(callId, durationSeconds > 0 ? 'ended' : 'missed', durationSeconds);
  };

  const contactUsersList = useMemo(() => {
    if (!me) return [];
    return contacts
      .map((c) => {
        const pUid = c.uid1 === me.uid ? c.uid2 : c.uid1;
        return userCache[pUid];
      })
      .filter((u): u is UserPublic => Boolean(u));
  }, [contacts, me, userCache]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (chatFilter !== 'all' && c.type !== chatFilter) return false;
      if (!sidebarSearch.trim()) return true;
      const otherUid = c.participantUids.find((id) => id !== me?.uid);
      const otherName = otherUid ? userCache[otherUid]?.displayName || '' : '';
      const label = (c.type === 'group' ? c.name : otherName).toLowerCase();
      return label.includes(sidebarSearch.toLowerCase());
    });
  }, [conversations, chatFilter, sidebarSearch, me?.uid, userCache]);

  const unreadNotifsCount = notifications.filter((n) => !n.isRead).length;

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <SkylinkLogo size={44} />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading Skylink...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !me || !privateSettings) {
    return (
      <AuthScreen
        unverifiedUser={firebaseUser && !firebaseUser.emailVerified ? firebaseUser : null}
        onRefreshVerification={async () => {
          if (auth.currentUser) {
            await auth.currentUser.reload();
            if (auth.currentUser.emailVerified) {
              window.location.reload();
            }
          }
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const navItems: { id: AppSection; label: string; icon: typeof MessageSquare; badge?: number }[] = [
    { id: 'chats', label: 'Chats', icon: MessageSquare },
    { id: 'contacts', label: 'Contacts', icon: Users, badge: incomingRequests.length || undefined },
    { id: 'calls', label: 'Calls', icon: Phone },
    { id: 'notifications', label: 'Alerts', icon: Bell, badge: unreadNotifsCount || undefined },
    { id: 'bookmarks', label: 'Saved', icon: Bookmark },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSendMessageInConv = async (payload: {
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
  }) => {
    const convId = payload.targetConvId || activeConvId;
    if (!convId || !me) return;
    const conv = conversations.find((c) => c.id === convId);
    if (!conv) return;

    let finalBody = payload.text;
    let isEncrypted = false;
    let iv = '';
    const preview =
      payload.type === 'text'
        ? payload.text
        : payload.type === 'image'
          ? 'Sent an image'
          : payload.type === 'video'
            ? 'Sent a video'
            : payload.type === 'audio'
              ? 'Sent a voice note'
              : payload.type === 'file'
                ? `Shared file: ${payload.mediaName || 'Document'}`
                : payload.text;

    if (
      payload.type === 'text' &&
      conv.type === 'direct' &&
      privateSettings.e2eeEnabled &&
      privateKeyRef.current
    ) {
      const pUid = conv.participantUids.find((id) => id !== me.uid);
      const partnerPub = pUid ? userCache[pUid]?.publicKey : undefined;
      if (partnerPub) {
        const enc = await encryptMessageText(payload.text, privateKeyRef.current, partnerPub);
        finalBody = enc.ciphertext;
        iv = enc.iv;
        isEncrypted = true;
      }
    }

    await sendChatMessage({
      convId,
      sender: me,
      type: payload.type,
      text: finalBody,
      previewText: isEncrypted ? 'Encrypted message' : preview,
      isEncrypted,
      iv,
      mediaUrl: payload.mediaUrl,
      mediaName: payload.mediaName,
      mediaSize: payload.mediaSize,
      mediaMime: payload.mediaMime,
      replyToId: payload.replyToId,
      replyToText: payload.replyToText,
      replyToSender: payload.replyToSender,
      forwardedFrom: payload.forwardedFrom,
    });

    const recipientUids = conv.participantUids.filter((id) => id !== me.uid);
    getSkylinkSocket()?.emit('message:ping', {
      convId,
      recipientUids,
      preview: isEncrypted ? 'New encrypted message' : preview,
      senderName: me.displayName,
      senderPhoto: me.photoURL,
    });

    // Record notification for recipients
    await Promise.all(
      recipientUids.map((rUid) =>
        createNotification({
          userId: rUid,
          type: 'message',
          title: conv.type === 'group' ? `${me.displayName} in ${conv.name}` : me.displayName,
          body: isEncrypted ? 'Sent you an encrypted message' : preview,
          actorId: me.uid,
          actorName: me.displayName,
          actorPhoto: me.photoURL,
          linkId: convId,
        }),
      ),
    );
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col md:flex-row bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex w-16 shrink-0 flex-col items-center justify-between border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 py-4">
        <div className="flex flex-col items-center gap-5">
          <button
            onClick={() => setSection('chats')}
            title="Skylink Home"
            className="focus:outline-none"
          >
            <SkylinkLogo size={34} />
          </button>

          <nav className="flex flex-col items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  title={item.label}
                  className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? 'bg-[#0078D4] text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.badge && item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white font-mono-tabular">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button
            onClick={() => setSection('settings')}
            title={`${me.displayName} (${STATUS_META[me.status].label})`}
          >
            <UserAvatar name={me.displayName} photoURL={me.photoURL} status={me.status} size="sm" />
          </button>
        </div>
      </aside>

      {/* Conversations Sidebar (Visible on Chats section on Desktop, or on Mobile when no chat is open) */}
      {section === 'chats' && (
        <aside
          className={`${
            activeConvId ? 'hidden md:flex' : 'flex'
          } w-full md:w-80 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 h-full overflow-hidden`}
        >
          {/* User Profile & Quick Actions Header */}
          <div className="border-b border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar name={me.displayName} photoURL={me.photoURL} status={me.status} size="sm" />
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {me.displayName}
                  </div>
                  <select
                    value={me.status}
                    onChange={(e) => handleStatusChange(e.target.value as PresenceStatus)}
                    aria-label="Presence status"
                    className="bg-transparent text-xs font-medium text-slate-500 dark:text-slate-400 focus:outline-none cursor-pointer"
                  >
                    <option value="online">Online</option>
                    <option value="busy">Busy</option>
                    <option value="dnd">Do Not Disturb</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>
              </div>

              <button
                onClick={() => setShowCreateGroup(true)}
                title="Create new group"
                className="inline-flex items-center gap-1 rounded-xl bg-[#0078D4] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0263B0] transition-colors shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Group</span>
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-[#0078D4] focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              {(['all', 'direct', 'group'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setChatFilter(tab)}
                  className={`flex-1 rounded-lg py-1 text-xs font-medium capitalize transition-colors ${
                    chatFilter === tab
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'direct' ? 'Direct' : 'Groups'}
                </button>
              ))}
            </div>
          </div>

          {/* Conversations List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-900">
            {filteredConversations.length === 0 ? (
              <div className="p-8 text-center">
                <MessageSquare className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  No conversations yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Find contacts or create a group to start messaging.
                </p>
                <button
                  onClick={() => setSection('contacts')}
                  className="mt-4 rounded-xl bg-[#0078D4] px-4 py-2 text-xs font-medium text-white hover:bg-[#0263B0]"
                >
                  Browse Contacts
                </button>
              </div>
            ) : (
              filteredConversations.map((c) => {
                const isSelected = c.id === activeConvId;
                const partnerUid = c.participantUids.find((id) => id !== me.uid);
                const partner = partnerUid ? userCache[partnerUid] : null;
                const liveStatus = partnerUid
                  ? (presenceMap[partnerUid] as PresenceStatus) || partner?.status
                  : undefined;
                const title =
                  c.type === 'group' ? c.name : partner?.displayName || 'Direct Chat';
                const photo = c.type === 'group' ? c.photoURL : partner?.photoURL;
                const timeStr = c.lastMessageAt?.toDate
                  ? c.lastMessageAt.toDate().toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';

                return (
                  <button
                    key={c.id}
                    onClick={() => setActiveConvId(c.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-sky-50/90 dark:bg-sky-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <UserAvatar
                      name={title}
                      photoURL={photo}
                      status={c.type === 'direct' ? liveStatus : undefined}
                      isGroup={c.type === 'group'}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {title}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono-tabular shrink-0">
                          {timeStr}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {c.lastMessageText || 'No messages yet'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex min-w-0 overflow-hidden pb-14 md:pb-0">
        {section === 'chats' && (
          <>
            {activeConversation ? (
              <>
                <ChatViewport
                  conversation={activeConversation}
                  me={me}
                  partner={activePartner}
                  members={activeMembers}
                  messages={decryptedMessages}
                  typingUsers={Object.entries(typingByConv[activeConversation.id] || {})
                    .filter(([uId]) => uId !== me.uid)
                    .map(([, name]) => name)}
                  bookmarks={bookmarks}
                  allConversations={conversations}
                  userCache={userCache}
                  isBlocked={Boolean(activePartner && blockedUids.has(activePartner.uid))}
                  e2eeActive={Boolean(
                    activeConversation.type === 'direct' &&
                      privateSettings.e2eeEnabled &&
                      activePartner?.publicKey,
                  )}
                  infoOpen={infoOpen}
                  onBackMobile={() => setActiveConvId(null)}
                  onToggleInfo={() => setInfoOpen(!infoOpen)}
                  onStartAudioCall={() => handleStartCall(activeConversation, 'audio')}
                  onStartVideoCall={() =>
                    handleStartCall(
                      activeConversation,
                      activeConversation.type === 'group' ? 'group' : 'video',
                    )
                  }
                  onSendMessage={handleSendMessageInConv}
                  onEditMessage={async (msgId, newText) => {
                    let finalBody = newText;
                    let isEncrypted = false;
                    let iv = '';
                    if (
                      activeConversation.type === 'direct' &&
                      privateSettings.e2eeEnabled &&
                      privateKeyRef.current &&
                      activePartner?.publicKey
                    ) {
                      const enc = await encryptMessageText(
                        newText,
                        privateKeyRef.current,
                        activePartner.publicKey,
                      );
                      finalBody = enc.ciphertext;
                      iv = enc.iv;
                      isEncrypted = true;
                    }
                    await editChatMessage(activeConversation.id, msgId, finalBody, isEncrypted, iv);
                  }}
                  onDeleteMessage={(msgId) => softDeleteChatMessage(activeConversation.id, msgId)}
                  onTogglePin={(msgId, curr) => toggleMessagePin(activeConversation.id, msgId, curr)}
                  onToggleReaction={(msg, em) =>
                    toggleMessageReaction(activeConversation.id, msg, me.uid, em)
                  }
                  onToggleBookmark={async (msg, resolvedText) => {
                    const isSaved = bookmarks.some((b) => b.messageId === msg.id);
                    if (isSaved) {
                      await removeBookmark(me.uid, msg.id);
                    } else {
                      const cName =
                        activeConversation.type === 'group'
                          ? activeConversation.name
                          : activePartner?.displayName || 'Direct Chat';
                      await bookmarkMessage(me.uid, activeConversation.id, cName, msg, resolvedText);
                    }
                  }}
                  onTypingChange={(isTyping) => {
                    getSkylinkSocket()?.emit(isTyping ? 'typing:start' : 'typing:stop', {
                      convId: activeConversation.id,
                      displayName: me.displayName,
                    });
                  }}
                />

                {infoOpen && (
                  <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 lg:static lg:bg-transparent">
                    <ChatInfoDrawer
                      conversation={activeConversation}
                      me={me}
                      partner={activePartner}
                      members={activeMembers}
                      messages={decryptedMessages}
                      availableContacts={contactUsersList}
                      isBlocked={Boolean(activePartner && blockedUids.has(activePartner.uid))}
                      onClose={() => setInfoOpen(false)}
                      onStartAudioCall={() => handleStartCall(activeConversation, 'audio')}
                      onStartVideoCall={() =>
                        handleStartCall(
                          activeConversation,
                          activeConversation.type === 'group' ? 'group' : 'video',
                        )
                      }
                      onUpdateGroup={(name, description) =>
                        updateGroupDetails(activeConversation.id, { name, description })
                      }
                      onAddGroupMember={(user) => addGroupMember(activeConversation, user, me)}
                      onRemoveGroupMember={async (uid) => {
                        await removeGroupMember(activeConversation, uid);
                        if (uid === me.uid) {
                          setActiveConvId(null);
                          setInfoOpen(false);
                        }
                      }}
                      onToggleMemberRole={(uid, nextRole) =>
                        setGroupMemberRole(activeConversation.id, uid, nextRole)
                      }
                      onToggleBlock={async () => {
                        if (!activePartner) return;
                        if (blockedUids.has(activePartner.uid)) {
                          await unblockUser(me.uid, activePartner.uid);
                        } else {
                          await blockUser(me.uid, activePartner.uid);
                        }
                      }}
                      onReportUser={async (reason, details) => {
                        if (!activePartner) return;
                        await submitAbuseReport(
                          me.uid,
                          activePartner.uid,
                          activeConversation.id,
                          reason,
                          details,
                        );
                      }}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-slate-50/50 dark:bg-slate-950 p-8 text-center">
                <SkylinkLogo size={52} />
                <h2 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Welcome back, {me.displayName}
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  Select a conversation from the left sidebar, find contacts in the directory, or
                  launch a new group collaboration room.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => setSection('contacts')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Users className="h-4 w-4 text-[#0078D4]" />
                    Find Contacts
                  </button>
                  <button
                    onClick={() => setShowCreateGroup(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0078D4] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0263B0]"
                  >
                    <Video className="h-4 w-4" />
                    New Group Room
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {section === 'contacts' && (
          <ContactsScreen
            me={me}
            contacts={contacts}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            userCache={userCache}
            presenceMap={presenceMap}
            onSendRequest={(target) => sendContactRequest(me, target)}
            onAcceptRequest={(req) => acceptContactRequest(req)}
            onDeclineRequest={(reqId) => declineContactRequest(reqId)}
            onToggleFavorite={(c) => toggleFavoriteContact(c, me.uid)}
            onRemoveContact={(pairId) => removeContact(pairId)}
            onOpenChat={async (partner) => {
              const id = await createOrOpenDirectConversation(
                me,
                partner,
                privateSettings.e2eeEnabled,
              );
              setUserCache((prev) => ({ ...prev, [partner.uid]: partner }));
              setActiveConvId(id);
              setSection('chats');
            }}
            onStartCall={async (partner, type) => {
              const id = await createOrOpenDirectConversation(
                me,
                partner,
                privateSettings.e2eeEnabled,
              );
              setUserCache((prev) => ({ ...prev, [partner.uid]: partner }));
              const tempConv: Conversation = {
                id,
                type: 'direct',
                name: '',
                description: '',
                photoURL: '',
                createdBy: me.uid,
                participantUids: [me.uid, partner.uid].sort(),
                memberCount: 2,
                lastMessageText: '',
                lastMessageSenderId: '',
                e2eeEnabled: privateSettings.e2eeEnabled,
              };
              await handleStartCall(tempConv, type);
            }}
          />
        )}

        {section === 'calls' && (
          <CallsHistoryScreen
            me={me}
            callLogs={callLogs}
            userCache={userCache}
            onCallBack={(log) => {
              const conv = conversations.find((c) => c.id === log.conversationId);
              if (conv) {
                handleStartCall(conv, log.type);
              }
            }}
          />
        )}

        {section === 'notifications' && (
          <NotificationsScreen
            notifications={notifications}
            onMarkRead={markNotificationRead}
            onMarkAllRead={() => markAllNotificationsRead(notifications)}
            onDelete={deleteNotification}
            onNavigateFromNotification={(n) => {
              if (n.type === 'contact_request') {
                setSection('contacts');
              } else if (n.linkId) {
                setActiveConvId(n.linkId);
                setSection('chats');
              }
            }}
          />
        )}

        {section === 'bookmarks' && (
          <BookmarksScreen
            bookmarks={bookmarks}
            onOpenConversation={(convId) => {
              setActiveConvId(convId);
              setSection('chats');
            }}
            onRemoveBookmark={(msgId) => removeBookmark(me.uid, msgId)}
          />
        )}

        {section === 'settings' && (
          <SettingsScreen
            me={me}
            privateSettings={privateSettings}
            blockedUids={blockedUids}
            userCache={userCache}
            theme={theme}
            onUpdateProfile={async (updates) => {
              await updateMyPublicProfile(me.uid, updates);
              setMe((prev) => (prev ? { ...prev, ...updates } : prev));
              getSkylinkSocket()?.emit('presence:set', updates.status);
            }}
            onUpdatePrivacy={async (updates) => {
              await updateMyPrivateSettings(me.uid, updates);
              setPrivateSettings((prev) => (prev ? { ...prev, ...updates } : prev));
            }}
            onToggleTheme={toggleTheme}
            onUnblock={(targetUid) => unblockUser(me.uid, targetUid)}
            onSignOut={async () => {
              disconnectSkylinkSocket();
              await logOut();
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur h-14 px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setSection(item.id);
                if (item.id !== 'chats') setActiveConvId(null);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? 'text-[#0078D4] dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
              {item.badge && item.badge > 0 && (
                <span className="absolute top-0.5 right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Create Group Modal */}
      {showCreateGroup && (
        <CreateGroupModal
          contacts={contactUsersList}
          onClose={() => setShowCreateGroup(false)}
          onCreate={async (name, description, membersList, photoURL) => {
            const newId = await createGroupConversation(
              me,
              name,
              description,
              membersList,
              photoURL,
            );
            setActiveConvId(newId);
            setSection('chats');
          }}
        />
      )}

      {/* Floating Message Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-16 md:bottom-5 left-5 z-40 space-y-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-lg max-w-xs"
            >
              <UserAvatar name={t.senderName} photoURL={t.senderPhoto} size="sm" />
              <button
                onClick={() => {
                  setActiveConvId(t.convId);
                  setSection('chats');
                  setToasts((prev) => prev.filter((item) => item.id !== t.id));
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {t.senderName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {t.preview}
                </div>
              </button>
              <button
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Incoming Call Notification */}
      {incomingCall && !activeCall && (
        <IncomingCallBanner
          call={incomingCall}
          onReject={() => {
            getSkylinkSocket()?.emit('call:reject', {
              callId: incomingCall.callId,
              callerId: incomingCall.callerId,
            });
            updateCallLogStatus(incomingCall.callId, 'declined', 0);
            setIncomingCall(null);
          }}
          onAccept={async () => {
            const call = incomingCall;
            setIncomingCall(null);
            await updateCallLogStatus(call.callId, 'active', 0);
            setActiveCall({
              callId: call.callId,
              conversationId: call.conversationId,
              title: call.conversationName || call.callerName,
              type: call.type,
              isHost: false,
              targetUids: call.participantUids.filter((id) => id !== me.uid),
            });
          }}
        />
      )}

      {/* Active WebRTC Call Stage */}
      {activeCall && (
        <CallStage
          callId={activeCall.callId}
          conversationId={activeCall.conversationId}
          title={activeCall.title}
          callType={activeCall.type}
          me={me}
          isHost={activeCall.isHost}
          targetUids={activeCall.targetUids}
          onEndCall={handleEndCall}
        />
      )}
    </div>
  );
}
