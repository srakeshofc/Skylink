import type { Timestamp } from 'firebase/firestore';

export type PresenceStatus = 'online' | 'offline' | 'busy' | 'dnd';
export type ThemeMode = 'light' | 'dark';

export interface UserPublic {
  uid: string;
  displayName: string;
  username: string;
  emailHash: string;
  photoURL: string;
  bio: string;
  status: PresenceStatus;
  publicKey?: string;
  lastSeenAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivate {
  uid: string;
  email: string;
  e2eeEnabled: boolean;
  readReceiptsEnabled: boolean;
  showOnlineStatus: boolean;
  pushNotificationsEnabled: boolean;
  theme: ThemeMode;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ContactRequest {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromPhoto: string;
  toName: string;
  toPhoto: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ContactRecord {
  id: string;
  uid1: string;
  uid2: string;
  memberUids: string[];
  requestId: string;
  uid1Favorite: boolean;
  uid2Favorite: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  partner?: UserPublic;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  description: string;
  photoURL: string;
  createdBy: string;
  participantUids: string[];
  memberCount: number;
  lastMessageText: string;
  lastMessageAt?: Timestamp;
  lastMessageSenderId: string;
  e2eeEnabled: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConversationMember {
  uid: string;
  conversationId: string;
  role: 'admin' | 'member';
  displayName: string;
  photoURL: string;
  isMuted: boolean;
  lastReadAt?: Timestamp;
  joinedAt?: Timestamp;
}

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'file'
  | 'audio'
  | 'gif'
  | 'sticker'
  | 'call'
  | 'system';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  type: MessageType;
  text: string;
  decryptedText?: string;
  isEncrypted: boolean;
  iv: string;
  mediaUrl: string;
  mediaName: string;
  mediaSize: number;
  mediaMime: string;
  replyToId: string;
  replyToText: string;
  replyToSender: string;
  forwardedFrom: string;
  isEdited: boolean;
  isDeleted: boolean;
  isPinned: boolean;
  reactions: Record<string, string>;
  readBy: Record<string, Timestamp>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BookmarkRecord {
  id: string;
  messageId: string;
  conversationId: string;
  conversationName: string;
  senderName: string;
  text: string;
  mediaUrl: string;
  createdAt?: Timestamp;
}

export interface CallLog {
  id: string;
  conversationId: string;
  callerId: string;
  callerName: string;
  callerPhoto: string;
  participantUids: string[];
  type: 'audio' | 'video' | 'group';
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'declined';
  durationSeconds: number;
  startedAt?: Timestamp;
  endedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'message' | 'call' | 'missed_call' | 'contact_request' | 'group_invite' | 'system';
  title: string;
  body: string;
  actorId: string;
  actorName: string;
  actorPhoto: string;
  linkId: string;
  isRead: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IncomingCallPayload {
  callId: string;
  conversationId: string;
  conversationName: string;
  callerId: string;
  callerName: string;
  callerPhoto: string;
  type: 'audio' | 'video' | 'group';
  participantUids: string[];
}

export interface CallPeer {
  uid: string;
  name: string;
  photo: string;
  micMuted: boolean;
  cameraOff: boolean;
  screenSharing: boolean;
  stream?: MediaStream;
}

export type AppSection = 'chats' | 'contacts' | 'calls' | 'notifications' | 'bookmarks' | 'settings';
