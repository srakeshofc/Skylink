import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sha256Hex } from './crypto';
import type {
  BookmarkRecord,
  CallLog,
  ChatMessage,
  ContactRecord,
  ContactRequest,
  Conversation,
  ConversationMember,
  MessageType,
  NotificationItem,
  PresenceStatus,
  ThemeMode,
  UserPrivate,
  UserPublic,
} from '../types/skylink';

function sanitizeUsername(raw: string, uid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 28);
  const base = cleaned.length >= 2 ? cleaned : 'user';
  return `${base}_${uid.slice(0, 6).toLowerCase()}`.slice(0, 40);
}

export async function ensureUserProfile(
  user: User,
  publicKeyStr?: string,
): Promise<{ publicProfile: UserPublic; privateProfile: UserPrivate }> {
  const uid = user.uid;
  const pubRef = doc(db, 'usersPublic', uid);
  const privRef = doc(db, 'usersPrivate', uid);
  const email = (user.email || '').trim().slice(0, 254);
  const emailHash = await sha256Hex(email || uid);
  const displayName = (user.displayName || email.split('@')[0] || 'Skylink User').slice(0, 80);
  const photoURL = (user.photoURL || '').slice(0, 1500);

  try {
    const [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);
    let publicProfile: UserPublic;
    let privateProfile: UserPrivate;

    if (!pubSnap.exists()) {
      const username = sanitizeUsername(email.split('@')[0] || displayName, uid);
      const payload = {
        uid,
        displayName,
        username,
        emailHash,
        photoURL,
        bio: '',
        status: 'online' as PresenceStatus,
        ...(publicKeyStr ? { publicKey: publicKeyStr } : {}),
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(pubRef, payload);
      const fresh = await getDoc(pubRef);
      publicProfile = fresh.data() as UserPublic;
    } else {
      const updates: Record<string, unknown> = {
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        emailHash,
      };
      if (publicKeyStr) {
        updates.publicKey = publicKeyStr;
      }
      await updateDoc(pubRef, updates);
      publicProfile = { ...(pubSnap.data() as UserPublic), ...(publicKeyStr ? { publicKey: publicKeyStr } : {}) };
    }

    if (!privSnap.exists()) {
      const privPayload = {
        uid,
        email,
        e2eeEnabled: true,
        readReceiptsEnabled: true,
        showOnlineStatus: true,
        pushNotificationsEnabled: false,
        theme: 'light' as ThemeMode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privRef, privPayload);
      const freshPriv = await getDoc(privRef);
      privateProfile = freshPriv.data() as UserPrivate;
    } else {
      privateProfile = privSnap.data() as UserPrivate;
    }

    return { publicProfile, privateProfile };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `usersPublic/${uid}`);
  }
}

export async function updateMyPublicProfile(
  uid: string,
  updates: Partial<Pick<UserPublic, 'displayName' | 'username' | 'bio' | 'photoURL' | 'status'>>,
): Promise<void> {
  const path = `usersPublic/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp(), lastSeenAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = updates.displayName.trim().slice(0, 80);
    if (updates.username !== undefined) {
      clean.username = updates.username.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 40);
    }
    if (updates.bio !== undefined) clean.bio = updates.bio.trim().slice(0, 280);
    if (updates.photoURL !== undefined) clean.photoURL = updates.photoURL.trim().slice(0, 1500);
    if (updates.status !== undefined) clean.status = updates.status;
    await updateDoc(doc(db, 'usersPublic', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateMyPrivateSettings(
  uid: string,
  updates: Partial<
    Pick<
      UserPrivate,
      'e2eeEnabled' | 'readReceiptsEnabled' | 'showOnlineStatus' | 'pushNotificationsEnabled' | 'theme'
    >
  >,
): Promise<void> {
  const path = `usersPrivate/${uid}`;
  try {
    await updateDoc(doc(db, 'usersPrivate', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getUserPublicProfile(uid: string): Promise<UserPublic | null> {
  try {
    const snap = await getDoc(doc(db, 'usersPublic', uid));
    return snap.exists() ? (snap.data() as UserPublic) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usersPublic/${uid}`);
  }
}

export async function searchUsersDirectory(term: string, myUid: string): Promise<UserPublic[]> {
  const cleaned = term.trim().toLowerCase();
  if (!cleaned) return [];
  try {
    const resultsMap = new Map<string, UserPublic>();

    if (cleaned.includes('@')) {
      const hash = await sha256Hex(cleaned);
      const qHash = query(collection(db, 'usersPublic'), where('emailHash', '==', hash), limit(10));
      const snapHash = await getDocs(qHash);
      snapHash.forEach((d) => {
        const u = d.data() as UserPublic;
        if (u.uid !== myUid) resultsMap.set(u.uid, u);
      });
    }

    const snapAll = await getDocs(query(collection(db, 'usersPublic'), limit(50)));
    snapAll.forEach((d) => {
      const u = d.data() as UserPublic;
      if (u.uid === myUid) return;
      if (
        u.displayName.toLowerCase().includes(cleaned) ||
        u.username.toLowerCase().includes(cleaned)
      ) {
        resultsMap.set(u.uid, u);
      }
    });

    return Array.from(resultsMap.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'usersPublic');
  }
}

export async function listAllDirectoryUsers(myUid: string): Promise<UserPublic[]> {
  try {
    const snap = await getDocs(query(collection(db, 'usersPublic'), limit(50)));
    const list: UserPublic[] = [];
    snap.forEach((d) => {
      const u = d.data() as UserPublic;
      if (u.uid !== myUid) list.push(u);
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'usersPublic');
  }
}

export async function sendContactRequest(fromUser: UserPublic, toUser: UserPublic): Promise<void> {
  const reqId = `${fromUser.uid}_${toUser.uid}`;
  const ref = doc(db, 'contactRequests', reqId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const data = existing.data() as ContactRequest;
      if (data.status === 'pending' || data.status === 'accepted') return;
      await updateDoc(ref, {
        status: 'pending',
        fromName: fromUser.displayName.slice(0, 80),
        fromPhoto: fromUser.photoURL.slice(0, 1500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        fromUid: fromUser.uid,
        toUid: toUser.uid,
        fromName: fromUser.displayName.slice(0, 80),
        fromPhoto: fromUser.photoURL.slice(0, 1500),
        toName: toUser.displayName.slice(0, 80),
        toPhoto: toUser.photoURL.slice(0, 1500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await createNotification({
      userId: toUser.uid,
      type: 'contact_request',
      title: 'New Contact Request',
      body: `${fromUser.displayName} wants to connect with you on Skylink.`,
      actorId: fromUser.uid,
      actorName: fromUser.displayName,
      actorPhoto: fromUser.photoURL,
      linkId: reqId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `contactRequests/${reqId}`);
  }
}

export async function acceptContactRequest(req: ContactRequest): Promise<void> {
  const [uid1, uid2] = [req.fromUid, req.toUid].sort();
  const pairId = `${uid1}_${uid2}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'contactRequests', req.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'contacts', pairId), {
      uid1,
      uid2,
      memberUids: [uid1, uid2],
      requestId: req.id,
      uid1Favorite: false,
      uid2Favorite: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `contacts/${pairId}`);
  }
}

export async function declineContactRequest(reqId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'contactRequests', reqId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `contactRequests/${reqId}`);
  }
}

export async function toggleFavoriteContact(contact: ContactRecord, myUid: string): Promise<void> {
  try {
    const field = contact.uid1 === myUid ? 'uid1Favorite' : 'uid2Favorite';
    const current = contact.uid1 === myUid ? contact.uid1Favorite : contact.uid2Favorite;
    await updateDoc(doc(db, 'contacts', contact.id), {
      [field]: !current,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `contacts/${contact.id}`);
  }
}

export async function removeContact(pairId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'contacts', pairId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `contacts/${pairId}`);
  }
}

export async function blockUser(myUid: string, targetUid: string, reason = 'Blocked by user'): Promise<void> {
  try {
    await setDoc(doc(db, 'usersPrivate', myUid, 'blocked', targetUid), {
      blockedUid: targetUid,
      reason: reason.slice(0, 280),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `usersPrivate/${myUid}/blocked/${targetUid}`);
  }
}

export async function unblockUser(myUid: string, targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'usersPrivate', myUid, 'blocked', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `usersPrivate/${myUid}/blocked/${targetUid}`);
  }
}

export async function submitAbuseReport(
  reporterId: string,
  reportedUid: string,
  conversationId: string,
  reason: string,
  details: string,
): Promise<void> {
  const reportId = `rep_${crypto.randomUUID().slice(0, 16)}`;
  try {
    await setDoc(doc(db, 'abuseReports', reportId), {
      reporterId,
      reportedUid,
      conversationId: conversationId.slice(0, 128),
      reason: reason.slice(0, 100),
      details: details.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `abuseReports/${reportId}`);
  }
}

export async function createOrOpenDirectConversation(
  me: UserPublic,
  partner: UserPublic,
  e2eeEnabled = true,
): Promise<string> {
  const [uid1, uid2] = [me.uid, partner.uid].sort();
  const convId = `dm_${uid1}_${uid2}`;
  const convRef = doc(db, 'conversations', convId);

  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) return convId;

    const batch = writeBatch(db);
    batch.set(convRef, {
      type: 'direct',
      name: '',
      description: '',
      photoURL: '',
      createdBy: me.uid,
      participantUids: [uid1, uid2],
      memberCount: 2,
      lastMessageText: '',
      lastMessageAt: serverTimestamp(),
      lastMessageSenderId: '',
      e2eeEnabled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'conversations', convId, 'members', me.uid), {
      uid: me.uid,
      conversationId: convId,
      role: 'admin',
      displayName: me.displayName.slice(0, 80),
      photoURL: me.photoURL.slice(0, 1500),
      isMuted: false,
      lastReadAt: serverTimestamp(),
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'conversations', convId, 'members', partner.uid), {
      uid: partner.uid,
      conversationId: convId,
      role: 'admin',
      displayName: partner.displayName.slice(0, 80),
      photoURL: partner.photoURL.slice(0, 1500),
      isMuted: false,
      lastReadAt: serverTimestamp(),
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function createGroupConversation(
  me: UserPublic,
  name: string,
  description: string,
  members: UserPublic[],
  photoURL = '',
): Promise<string> {
  const convId = `grp_${crypto.randomUUID().slice(0, 16)}`;
  const uniqueMembers = new Map<string, UserPublic>();
  uniqueMembers.set(me.uid, me);
  members.forEach((m) => {
    if (uniqueMembers.size < 50) uniqueMembers.set(m.uid, m);
  });
  const participantUids = Array.from(uniqueMembers.keys());

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', convId), {
      type: 'group',
      name: name.trim().slice(0, 100),
      description: description.trim().slice(0, 500),
      photoURL: photoURL.trim().slice(0, 1500),
      createdBy: me.uid,
      participantUids,
      memberCount: participantUids.length,
      lastMessageText: `${me.displayName} created group "${name.trim()}"`.slice(0, 500),
      lastMessageAt: serverTimestamp(),
      lastMessageSenderId: me.uid,
      e2eeEnabled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    uniqueMembers.forEach((m) => {
      batch.set(doc(db, 'conversations', convId, 'members', m.uid), {
        uid: m.uid,
        conversationId: convId,
        role: m.uid === me.uid ? 'admin' : 'member',
        displayName: m.displayName.slice(0, 80),
        photoURL: m.photoURL.slice(0, 1500),
        isMuted: false,
        lastReadAt: serverTimestamp(),
        joinedAt: serverTimestamp(),
      });
    });

    const welcomeMsgRef = doc(db, 'conversations', convId, 'messages', `msg_${crypto.randomUUID().slice(0, 14)}`);
    batch.set(welcomeMsgRef, {
      senderId: me.uid,
      senderName: me.displayName.slice(0, 80),
      senderPhoto: me.photoURL.slice(0, 1500),
      type: 'system',
      text: `${me.displayName} created the group "${name.trim()}".`.slice(0, 4000),
      isEncrypted: false,
      iv: '',
      mediaUrl: '',
      mediaName: '',
      mediaSize: 0,
      mediaMime: '',
      replyToId: '',
      replyToText: '',
      replyToSender: '',
      forwardedFrom: '',
      isEdited: false,
      isDeleted: false,
      isPinned: false,
      reactions: {},
      readBy: { [me.uid]: serverTimestamp() },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Send group invite notifications
    await Promise.all(
      Array.from(uniqueMembers.values())
        .filter((m) => m.uid !== me.uid)
        .map((m) =>
          createNotification({
            userId: m.uid,
            type: 'group_invite',
            title: 'Added to Group',
            body: `${me.displayName} added you to "${name.trim()}".`,
            actorId: me.uid,
            actorName: me.displayName,
            actorPhoto: me.photoURL,
            linkId: convId,
          }),
        ),
    );

    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function updateGroupDetails(
  convId: string,
  updates: Partial<Pick<Conversation, 'name' | 'description' | 'photoURL'>>,
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 100);
    if (updates.description !== undefined) clean.description = updates.description.trim().slice(0, 500);
    if (updates.photoURL !== undefined) clean.photoURL = updates.photoURL.trim().slice(0, 1500);
    await updateDoc(doc(db, 'conversations', convId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
  }
}

export async function addGroupMember(
  conv: Conversation,
  newMember: UserPublic,
  actor: UserPublic,
): Promise<void> {
  if (conv.participantUids.includes(newMember.uid)) return;
  if (conv.participantUids.length >= 50) throw new Error('Group limit of 50 members reached.');
  const nextUids = [...conv.participantUids, newMember.uid];

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', conv.id), {
      participantUids: nextUids,
      memberCount: nextUids.length,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'conversations', conv.id, 'members', newMember.uid), {
      uid: newMember.uid,
      conversationId: conv.id,
      role: 'member',
      displayName: newMember.displayName.slice(0, 80),
      photoURL: newMember.photoURL.slice(0, 1500),
      isMuted: false,
      lastReadAt: serverTimestamp(),
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    await createNotification({
      userId: newMember.uid,
      type: 'group_invite',
      title: 'Added to Group',
      body: `${actor.displayName} added you to "${conv.name}".`,
      actorId: actor.uid,
      actorName: actor.displayName,
      actorPhoto: actor.photoURL,
      linkId: conv.id,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.id}/members/${newMember.uid}`);
  }
}

export async function removeGroupMember(conv: Conversation, targetUid: string): Promise<void> {
  const nextUids = conv.participantUids.filter((id) => id !== targetUid);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', conv.id), {
      participantUids: nextUids,
      memberCount: nextUids.length,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'conversations', conv.id, 'members', targetUid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${conv.id}/members/${targetUid}`);
  }
}

export async function setGroupMemberRole(
  convId: string,
  targetUid: string,
  role: 'admin' | 'member',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'members', targetUid), { role });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/members/${targetUid}`);
  }
}

export async function sendChatMessage(params: {
  convId: string;
  sender: UserPublic;
  type: MessageType;
  text: string;
  previewText: string;
  isEncrypted?: boolean;
  iv?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  mediaMime?: string;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  forwardedFrom?: string;
}): Promise<string> {
  const msgId = `msg_${crypto.randomUUID().slice(0, 16)}`;
  const msgRef = doc(db, 'conversations', params.convId, 'messages', msgId);
  const convRef = doc(db, 'conversations', params.convId);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      senderId: params.sender.uid,
      senderName: params.sender.displayName.slice(0, 80),
      senderPhoto: params.sender.photoURL.slice(0, 1500),
      type: params.type,
      text: params.text.slice(0, 4000),
      isEncrypted: Boolean(params.isEncrypted),
      iv: (params.iv || '').slice(0, 128),
      mediaUrl: (params.mediaUrl || '').slice(0, 1500),
      mediaName: (params.mediaName || '').slice(0, 255),
      mediaSize: Math.max(0, Math.min(52428800, params.mediaSize || 0)),
      mediaMime: (params.mediaMime || '').slice(0, 128),
      replyToId: (params.replyToId || '').slice(0, 128),
      replyToText: (params.replyToText || '').slice(0, 300),
      replyToSender: (params.replyToSender || '').slice(0, 80),
      forwardedFrom: (params.forwardedFrom || '').slice(0, 80),
      isEdited: false,
      isDeleted: false,
      isPinned: false,
      reactions: {},
      readBy: { [params.sender.uid]: serverTimestamp() },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessageText: params.previewText.slice(0, 500),
      lastMessageAt: serverTimestamp(),
      lastMessageSenderId: params.sender.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return msgId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${params.convId}/messages/${msgId}`);
  }
}

export async function editChatMessage(
  convId: string,
  msgId: string,
  newText: string,
  isEncrypted = false,
  iv = '',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      text: newText.slice(0, 4000),
      isEncrypted,
      iv: iv.slice(0, 128),
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function softDeleteChatMessage(convId: string, msgId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      text: 'This message was deleted.',
      isEncrypted: false,
      iv: '',
      isDeleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function toggleMessagePin(convId: string, msgId: string, currentPinned: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      isPinned: !currentPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function toggleMessageReaction(
  convId: string,
  msg: ChatMessage,
  myUid: string,
  emoji: string,
): Promise<void> {
  try {
    const nextReactions = { ...(msg.reactions || {}) };
    if (nextReactions[myUid] === emoji) {
      delete nextReactions[myUid];
    } else {
      nextReactions[myUid] = emoji;
    }
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msg.id}`);
  }
}

export async function markMessageRead(convId: string, msg: ChatMessage, myUid: string): Promise<void> {
  if (msg.readBy && msg.readBy[myUid]) return;
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      [`readBy.${myUid}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical read receipt update
  }
}

export async function bookmarkMessage(
  myUid: string,
  convId: string,
  convName: string,
  msg: ChatMessage,
  resolvedText: string,
): Promise<void> {
  try {
    await setDoc(doc(db, 'usersPrivate', myUid, 'bookmarks', msg.id), {
      messageId: msg.id,
      conversationId: convId,
      conversationName: convName.slice(0, 100),
      senderName: msg.senderName.slice(0, 80),
      text: resolvedText.slice(0, 1000),
      mediaUrl: (msg.mediaUrl || '').slice(0, 1500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `usersPrivate/${myUid}/bookmarks/${msg.id}`);
  }
}

export async function removeBookmark(myUid: string, msgId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'usersPrivate', myUid, 'bookmarks', msgId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `usersPrivate/${myUid}/bookmarks/${msgId}`);
  }
}

export async function createCallLog(params: {
  callId: string;
  conversationId: string;
  caller: UserPublic;
  participantUids: string[];
  type: 'audio' | 'video' | 'group';
}): Promise<void> {
  try {
    await setDoc(doc(db, 'callLogs', params.callId), {
      conversationId: params.conversationId,
      callerId: params.caller.uid,
      callerName: params.caller.displayName.slice(0, 80),
      callerPhoto: params.caller.photoURL.slice(0, 1500),
      participantUids: params.participantUids.slice(0, 50),
      type: params.type,
      status: 'ringing',
      durationSeconds: 0,
      startedAt: serverTimestamp(),
      endedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `callLogs/${params.callId}`);
  }
}

export async function updateCallLogStatus(
  callId: string,
  status: 'active' | 'ended' | 'missed' | 'declined',
  durationSeconds = 0,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'callLogs', callId), {
      status,
      durationSeconds: Math.max(0, Math.round(durationSeconds)),
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Call log may already be in terminal state
  }
}

export async function createNotification(params: {
  userId: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  actorId: string;
  actorName: string;
  actorPhoto: string;
  linkId: string;
}): Promise<void> {
  const notifId = `notif_${crypto.randomUUID().slice(0, 16)}`;
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      userId: params.userId,
      type: params.type,
      title: params.title.slice(0, 120),
      body: params.body.slice(0, 300),
      actorId: params.actorId,
      actorName: params.actorName.slice(0, 80),
      actorPhoto: params.actorPhoto.slice(0, 1500),
      linkId: params.linkId.slice(0, 128),
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification creation
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.isRead).slice(0, 50);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
  }
}

// Live Subscriptions
export function subscribeConversations(
  uid: string,
  callback: (convs: Conversation[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participantUids', 'array-contains', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }));
      list.sort((a, b) => {
        const ta = (a.lastMessageAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        const tb = (b.lastMessageAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
      callback(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations'),
  );
}

export function subscribeConversationMembers(
  convId: string,
  callback: (members: ConversationMember[]) => void,
): Unsubscribe {
  const path = `conversations/${convId}/members`;
  const q = query(collection(db, 'conversations', convId, 'members'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => d.data() as ConversationMember));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeMessages(
  convId: string,
  callback: (msgs: ChatMessage[]) => void,
): Unsubscribe {
  const path = `conversations/${convId}/messages`;
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150),
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeContacts(
  uid: string,
  callback: (contacts: ContactRecord[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'contacts'), where('memberUids', 'array-contains', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactRecord, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'contacts'),
  );
}

export function subscribeIncomingRequests(
  uid: string,
  callback: (reqs: ContactRequest[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'contactRequests'), where('toUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ContactRequest, 'id'>) }))
          .filter((r) => r.status === 'pending'),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'contactRequests'),
  );
}

export function subscribeOutgoingRequests(
  uid: string,
  callback: (reqs: ContactRequest[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'contactRequests'), where('fromUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ContactRequest, 'id'>) }))
          .filter((r) => r.status === 'pending'),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'contactRequests'),
  );
}

export function subscribeCallLogs(uid: string, callback: (logs: CallLog[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'callLogs'),
    where('participantUids', 'array-contains', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CallLog, 'id'>) }));
      list.sort((a, b) => {
        const ta = (a.startedAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        const tb = (b.startedAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
      callback(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'callLogs'),
  );
}

export function subscribeNotifications(
  uid: string,
  callback: (items: NotificationItem[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
      list.sort((a, b) => {
        const ta = (a.createdAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
      callback(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications'),
  );
}

export function subscribeBookmarks(
  uid: string,
  callback: (items: BookmarkRecord[]) => void,
): Unsubscribe {
  const path = `usersPrivate/${uid}/bookmarks`;
  const q = query(collection(db, 'usersPrivate', uid, 'bookmarks'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookmarkRecord, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeBlockedUsers(
  uid: string,
  callback: (blockedUids: Set<string>) => void,
): Unsubscribe {
  const path = `usersPrivate/${uid}/blocked`;
  const q = query(collection(db, 'usersPrivate', uid, 'blocked'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const set = new Set<string>();
      snap.forEach((d) => set.add(d.id));
      callback(set);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}
