import { useState } from 'react';
import {
  Ban,
  Crown,
  FileText,
  Flag,
  Lock,
  LogOut,
  Pencil,
  Phone,
  Pin,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  Conversation,
  ConversationMember,
  UserPublic,
} from '../types/skylink';
import { STATUS_META, UserAvatar } from './BrandMark';

interface ChatInfoDrawerProps {
  conversation: Conversation;
  me: UserPublic;
  partner: UserPublic | null;
  members: ConversationMember[];
  messages: ChatMessage[];
  availableContacts: UserPublic[];
  isBlocked: boolean;
  onClose: () => void;
  onStartAudioCall: () => void;
  onStartVideoCall: () => void;
  onUpdateGroup: (name: string, description: string) => Promise<void>;
  onAddGroupMember: (user: UserPublic) => Promise<void>;
  onRemoveGroupMember: (uid: string) => Promise<void>;
  onToggleMemberRole: (uid: string, nextRole: 'admin' | 'member') => Promise<void>;
  onToggleBlock: () => Promise<void>;
  onReportUser: (reason: string, details: string) => Promise<void>;
}

export function ChatInfoDrawer({
  conversation,
  me,
  partner,
  members,
  messages,
  availableContacts,
  isBlocked,
  onClose,
  onStartAudioCall,
  onStartVideoCall,
  onUpdateGroup,
  onAddGroupMember,
  onRemoveGroupMember,
  onToggleMemberRole,
  onToggleBlock,
  onReportUser,
}: ChatInfoDrawerProps) {
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState(conversation.name);
  const [groupDesc, setGroupDesc] = useState(conversation.description);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('Spam or unwanted messages');
  const [reportDetails, setReportDetails] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const myMember = members.find((m) => m.uid === me.uid);
  const isGroupAdmin = conversation.type === 'group' && myMember?.role === 'admin';

  const mediaMessages = messages.filter(
    (m) => !m.isDeleted && (m.type === 'image' || m.type === 'video'),
  );
  const fileMessages = messages.filter((m) => !m.isDeleted && m.type === 'file');
  const pinnedMessages = messages.filter((m) => !m.isDeleted && m.isPinned);

  const nonMembers = availableContacts.filter(
    (c) => !conversation.participantUids.includes(c.uid),
  );

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    await onUpdateGroup(groupName.trim(), groupDesc.trim());
    setEditingGroup(false);
    setFeedback('Group details updated.');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onReportUser(reportReason, reportDetails);
    setShowReportForm(false);
    setReportDetails('');
    setFeedback('Report submitted. Thank you for keeping Skylink safe.');
  };

  return (
    <aside className="w-full lg:w-80 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          {conversation.type === 'group' ? 'Group Details' : 'Contact Info'}
        </h2>
        <button
          onClick={onClose}
          aria-label="Close details panel"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {feedback && (
          <div className="rounded-lg border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/50 px-3 py-2 text-xs text-sky-800 dark:text-sky-200">
            {feedback}
          </div>
        )}

        {/* Header Profile Card */}
        <div className="flex flex-col items-center text-center">
          <UserAvatar
            name={conversation.type === 'group' ? conversation.name : partner?.displayName || 'User'}
            photoURL={conversation.type === 'group' ? conversation.photoURL : partner?.photoURL}
            status={conversation.type === 'direct' ? partner?.status : undefined}
            isGroup={conversation.type === 'group'}
            size="xl"
          />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            {conversation.type === 'group' ? conversation.name : partner?.displayName || 'Direct Chat'}
          </h3>
          {conversation.type === 'direct' && partner && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              @{partner.username} ·{' '}
              <span className={STATUS_META[partner.status]?.textClass}>
                {STATUS_META[partner.status]?.label}
              </span>
            </p>
          )}
          {conversation.type === 'direct' && partner?.bio && (
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {partner.bio}
            </p>
          )}
          {conversation.type === 'group' && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {conversation.description || 'Group workspace'} · {members.length} members
            </p>
          )}

          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={onStartAudioCall}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Phone className="h-3.5 w-3.5 text-[#0078D4]" />
              Audio Call
            </button>
            <button
              onClick={onStartVideoCall}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0078D4] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0263B0] transition-colors"
            >
              <Video className="h-3.5 w-3.5" />
              Video Call
            </button>
          </div>
        </div>

        {/* E2EE Verification */}
        {conversation.type === 'direct' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              End-to-End Encryption
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {partner?.publicKey
                ? 'Messages in this conversation are encrypted with ECDH P-256 and AES-GCM-256.'
                : 'Encryption activates automatically once both participants sign in on this device.'}
            </p>
          </div>
        )}

        {/* Group Management */}
        {conversation.type === 'group' && (
          <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Members ({members.length})
              </span>
              <div className="flex items-center gap-1.5">
                {isGroupAdmin && (
                  <>
                    <button
                      onClick={() => setEditingGroup(!editingGroup)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      onClick={() => setShowAddMember(!showAddMember)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#0078D4] hover:bg-sky-50 dark:hover:bg-sky-950/40"
                    >
                      <UserPlus className="h-3 w-3" />
                      Add
                    </button>
                  </>
                )}
              </div>
            </div>

            {editingGroup && isGroupAdmin && (
              <form onSubmit={handleSaveGroup} className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Group name"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingGroup(false)}
                    className="text-xs text-slate-500 px-2 py-1"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0078D4] px-3 py-1 text-xs font-medium text-white"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {showAddMember && isGroupAdmin && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 max-h-40 overflow-y-auto">
                {nonMembers.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    All your contacts are already in this group.
                  </p>
                ) : (
                  nonMembers.map((u) => (
                    <button
                      key={u.uid}
                      onClick={async () => {
                        await onAddGroupMember(u);
                        setShowAddMember(false);
                        setFeedback(`${u.displayName} added to group.`);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {u.displayName}
                      </span>
                      <span className="text-xs text-[#0078D4] font-medium">Add</span>
                    </button>
                  ))
                )}
              </div>
            )}

            <div className="space-y-2">
              {members.map((m) => (
                <div key={m.uid} className="flex items-center justify-between gap-2 py-1">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar name={m.displayName} photoURL={m.photoURL} size="xs" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {m.displayName} {m.uid === me.uid ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {m.role === 'admin' ? 'Group Admin' : 'Member'}
                      </div>
                    </div>
                  </div>
                  {isGroupAdmin && m.uid !== me.uid && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() =>
                          onToggleMemberRole(m.uid, m.role === 'admin' ? 'member' : 'admin')
                        }
                        title={m.role === 'admin' ? 'Remove admin role' : 'Assign admin role'}
                        className={`rounded-md p-1 transition-colors ${
                          m.role === 'admin'
                            ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Crown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => onRemoveGroupMember(m.uid)}
                        title="Remove from group"
                        className="rounded-md p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={() => onRemoveGroupMember(me.uid)}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/50 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Group
            </button>
          </div>
        )}

        {/* Pinned Messages */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            <Pin className="h-3.5 w-3.5 text-[#0078D4]" />
            Pinned Messages ({pinnedMessages.length})
          </div>
          {pinnedMessages.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No pinned messages in this conversation yet.
            </p>
          ) : (
            <div className="space-y-2">
              {pinnedMessages.slice(0, 5).map((pm) => (
                <div
                  key={pm.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-2.5 text-xs"
                >
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {pm.senderName}
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400 line-clamp-2">
                    {pm.decryptedText || pm.text || pm.mediaName}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Shared Media */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Shared Media ({mediaMessages.length})
          </div>
          {mediaMessages.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No shared photos or videos yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {mediaMessages.slice(0, 9).map((m) => (
                <a
                  key={m.id}
                  href={m.mediaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="aspect-square overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800"
                >
                  {m.type === 'image' ? (
                    <img
                      src={m.mediaUrl}
                      alt={m.mediaName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <video src={m.mediaUrl} className="h-full w-full object-cover" />
                  )}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Shared Documents */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Shared Files ({fileMessages.length})
          </div>
          {fileMessages.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No shared documents yet.</p>
          ) : (
            <div className="space-y-1.5">
              {fileMessages.slice(0, 6).map((f) => (
                <a
                  key={f.id}
                  href={f.mediaUrl}
                  download={f.mediaName}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#0078D4]" />
                  <span className="truncate flex-1 text-slate-700 dark:text-slate-200">
                    {f.mediaName}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Safety Controls for DM */}
        {conversation.type === 'direct' && partner && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
            <button
              onClick={onToggleBlock}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                isBlocked
                  ? 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
              }`}
            >
              <Ban className="h-3.5 w-3.5" />
              {isBlocked ? 'Unblock User' : 'Block User'}
            </button>
            <button
              onClick={() => setShowReportForm(!showReportForm)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Flag className="h-3.5 w-3.5" />
              Report Abuse or Spam
            </button>

            {showReportForm && (
              <form
                onSubmit={handleReportSubmit}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  Submit Report
                </div>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                >
                  <option>Spam or unwanted messages</option>
                  <option>Harassment or abusive behavior</option>
                  <option>Impersonation or phishing</option>
                  <option>Other safety concern</option>
                </select>
                <textarea
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Optional context..."
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReportForm(false)}
                    className="text-xs text-slate-500 px-2 py-1"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
                  >
                    Submit
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
