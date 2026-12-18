import { useEffect, useState } from 'react';
import {
  Check,
  MessageSquare,
  Phone,
  Search,
  Star,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { ContactRecord, ContactRequest, UserPublic } from '../types/skylink';
import { STATUS_META, UserAvatar } from './BrandMark';
import { listAllDirectoryUsers, searchUsersDirectory } from '../lib/firestoreService';

interface ContactsScreenProps {
  me: UserPublic;
  contacts: ContactRecord[];
  incomingRequests: ContactRequest[];
  outgoingRequests: ContactRequest[];
  userCache: Record<string, UserPublic>;
  presenceMap: Record<string, string>;
  onSendRequest: (target: UserPublic) => Promise<void>;
  onAcceptRequest: (req: ContactRequest) => Promise<void>;
  onDeclineRequest: (reqId: string) => Promise<void>;
  onToggleFavorite: (contact: ContactRecord) => Promise<void>;
  onRemoveContact: (pairId: string) => Promise<void>;
  onOpenChat: (partner: UserPublic) => Promise<void>;
  onStartCall: (partner: UserPublic, type: 'audio' | 'video') => Promise<void>;
}

export function ContactsScreen({
  me,
  contacts,
  incomingRequests,
  outgoingRequests,
  userCache,
  presenceMap,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onToggleFavorite,
  onRemoveContact,
  onOpenChat,
  onStartCall,
}: ContactsScreenProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [directoryResults, setDirectoryResults] = useState<UserPublic[]>([]);
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<'all' | 'online' | 'favorites'>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadDirectory = async () => {
      setSearching(true);
      try {
        const res = searchTerm.trim()
          ? await searchUsersDirectory(searchTerm, me.uid)
          : await listAllDirectoryUsers(me.uid);
        if (active) setDirectoryResults(res);
      } finally {
        if (active) setSearching(false);
      }
    };
    const timer = window.setTimeout(loadDirectory, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchTerm, me.uid]);

  const contactPartnerUids = new Set(
    contacts.map((c) => (c.uid1 === me.uid ? c.uid2 : c.uid1)),
  );
  const outgoingUids = new Set(outgoingRequests.map((r) => r.toUid));
  const incomingUids = new Set(incomingRequests.map((r) => r.fromUid));

  const enrichedContacts = contacts
    .map((c) => {
      const partnerUid = c.uid1 === me.uid ? c.uid2 : c.uid1;
      const partner = userCache[partnerUid] || c.partner;
      const liveStatus = (presenceMap[partnerUid] as UserPublic['status']) || partner?.status || 'offline';
      const isFav = c.uid1 === me.uid ? c.uid1Favorite : c.uid2Favorite;
      return { record: c, partnerUid, partner, liveStatus, isFav };
    })
    .filter((item) => {
      if (!item.partner) return false;
      if (filter === 'online') return item.liveStatus === 'online';
      if (filter === 'favorites') return item.isFav;
      return true;
    });

  const discoverableUsers = directoryResults.filter((u) => !contactPartnerUids.has(u.uid));

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950 p-6 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Contacts & Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Search people by name, username, or exact email address, manage requests, and start calls.
          </p>
        </div>

        {statusMsg && (
          <div className="flex items-center justify-between rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/40 px-4 py-2.5 text-sm text-sky-800 dark:text-sky-200">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Incoming Requests */}
        {incomingRequests.length > 0 && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Pending Contact Requests ({incomingRequests.length})
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {incomingRequests.map((req) => (
                <div key={req.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar name={req.fromName} photoURL={req.fromPhoto} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {req.fromName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Wants to connect on Skylink
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onDeclineRequest(req.id)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Decline
                    </button>
                    <button
                      onClick={async () => {
                        await onAcceptRequest(req);
                        setStatusMsg(`${req.fromName} added to your contacts.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0078D4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0263B0]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* My Contacts */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              My Contacts ({contacts.length})
            </h2>
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              {(['all', 'online', 'favorites'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    filter === tab
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {enrichedContacts.length === 0 ? (
            <div className="py-10 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                {filter === 'all' ? 'No contacts yet' : `No ${filter} contacts`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Find people in the Skylink directory below and send a contact request.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {enrichedContacts.map(({ record, partner, liveStatus, isFav }) =>
                partner ? (
                  <div
                    key={record.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={partner.displayName}
                        photoURL={partner.photoURL}
                        status={liveStatus}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {partner.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{partner.username} ·{' '}
                          <span className={STATUS_META[liveStatus]?.textClass}>
                            {STATUS_META[liveStatus]?.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onToggleFavorite(record)}
                        title={isFav ? 'Remove favorite' : 'Add to favorites'}
                        className={`rounded-xl p-2 transition-colors ${
                          isFav
                            ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${isFav ? 'fill-amber-500' : ''}`} />
                      </button>
                      <button
                        onClick={() => onOpenChat(partner)}
                        title="Send message"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Chat
                      </button>
                      <button
                        onClick={() => onStartCall(partner, 'audio')}
                        title="Audio call"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onStartCall(partner, 'video')}
                        title="Video call"
                        className="rounded-xl bg-[#0078D4] p-2 text-white hover:bg-[#0263B0]"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onRemoveContact(record.id)}
                        title="Remove contact"
                        className="rounded-xl p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : null,
              )}
            </div>
          )}
        </section>

        {/* Find People Directory */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Find People on Skylink
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Search by display name, @username, or full email address
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Name, username, or email..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0078D4] focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
              />
            </div>
          </div>

          {searching ? (
            <div className="py-8 text-center text-xs text-slate-500">Searching directory...</div>
          ) : discoverableUsers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {searchTerm.trim()
                ? 'No matching users found. Invite teammates to sign in to Skylink!'
                : 'No additional users in the directory yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {discoverableUsers.map((u) => {
                const alreadySent = outgoingUids.has(u.uid);
                const sentToMe = incomingUids.has(u.uid);
                const liveStatus = (presenceMap[u.uid] as UserPublic['status']) || u.status;

                return (
                  <div
                    key={u.uid}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar name={u.displayName} photoURL={u.photoURL} status={liveStatus} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {u.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{u.username}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onOpenChat(u)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Message
                      </button>
                      {alreadySent ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 px-2">
                          <UserCheck className="h-3.5 w-3.5" />
                          Sent
                        </span>
                      ) : sentToMe ? (
                        <span className="text-xs font-medium text-[#0078D4] px-2">
                          Requested you
                        </span>
                      ) : (
                        <button
                          onClick={async () => {
                            await onSendRequest(u);
                            setStatusMsg(`Contact request sent to ${u.displayName}.`);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#0078D4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0263B0]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
