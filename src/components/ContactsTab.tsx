import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MessageSquare,
  UserPlus,
  Star,
  Ban,
  ShieldCheck,
  Check,
  X,
  Clock,
} from 'lucide-react';
import { useCipher } from '../context/CipherContext';
import { resolveUserPulse } from '../lib/presence';
import {
  formatHandle,
  getEffectiveAvatarUrl,
  sanitizeUsernameInput,
} from '../lib/usernames';
import { PublicUser } from '../types/cipher';
import { Avatar } from './Avatar';
import { FullscreenDpModal } from './FullscreenDpModal';

export const ContactsTab: React.FC<{
  onOpenChat: (chatId: string) => void;
}> = ({ onOpenChat }) => {
  const {
    firebaseUser,
    usersMap,
    myPublicUser,
    myPrivateUser,
    contactRequestsIncoming,
    contactRequestsOutgoing,
    acceptedContactIds,
    searchUsersByUsername,
    sendContactRequest,
    respondToContactRequest,
    startDirectChat,
    toggleCloseCircle,
    blockUser,
    isDecoyActive,
    lookupRateLimitedUntilMs,
  } = useCipher();

  const contactNicknames = myPrivateUser?.contactNicknames;

  const uid = firebaseUser?.uid || '';
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState('');
  const [dpModalUser, setDpModalUser] = useState<PublicUser | null>(null);

  const closeCircleSet = useMemo(
    () => new Set(myPrivateUser?.closeCircleIds || []),
    [myPrivateUser?.closeCircleIds]
  );
  const blockedIds = useMemo(
    () => myPrivateUser?.blockedUserIds || [],
    [myPrivateUser?.blockedUserIds]
  );
  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const pendingIncoming = useMemo(
    () =>
      contactRequestsIncoming.filter(
        (r) => r.status === 'pending' && !blockedSet.has(r.fromUid)
      ),
    [contactRequestsIncoming, blockedSet]
  );

  const pendingOutgoing = useMemo(
    () =>
      contactRequestsOutgoing.filter(
        (r) => r.status === 'pending' && !blockedSet.has(r.toUid)
      ),
    [contactRequestsOutgoing, blockedSet]
  );

  const pendingOutgoingToSet = useMemo(
    () => new Set(pendingOutgoing.map((r) => r.toUid)),
    [pendingOutgoing]
  );

  const pendingIncomingFromMap = useMemo(() => {
    const m: Record<string, (typeof pendingIncoming)[number]> = {};
    for (const r of pendingIncoming) {
      m[r.fromUid] = r;
    }
    return m;
  }, [pendingIncoming]);

  // Query users by @username when search input changes
  useEffect(() => {
    const clean = sanitizeUsernameInput(search);
    if (!clean) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchUsersByUsername(clean);
        if (!cancelled) {
          setSearchResults(res);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, searchUsersByUsername]);

  // Mutual accepted contacts only (no phone numbers)
  const acceptedContacts = useMemo(() => {
    const list: PublicUser[] = [];
    acceptedContactIds.forEach((cid) => {
      if (blockedSet.has(cid)) return;
      const u = usersMap[cid];
      if (u && u.username) {
        list.push(u);
      }
    });
    return list.sort((a, b) =>
      (a.username || '').localeCompare(b.username || '')
    );
  }, [acceptedContactIds, blockedSet, usersMap]);

  const isSearching = Boolean(sanitizeUsernameInput(search));

  return (
    <div className="flex flex-col h-full bg-transparent text-slate-900 dark:text-slate-100">
      <div className="px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-1 z-20 shrink-0">
        <header className="cipher-glass-bar cipher-glass-refraction rounded-[26px] px-4 py-2.5 border">
          <div className="flex items-center justify-between h-11">
            <h1 className="font-display text-xl font-bold tracking-tight">
              Circles
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {acceptedContacts.length} trusted
            </span>
          </div>
          <div className="relative flex items-center pt-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none z-10" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search @username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="w-full h-10 pl-10 pr-9 rounded-2xl cipher-glass-surface text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer cipher-press"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(env(safe-area-inset-bottom,0px)+100px)] lg:pb-6 space-y-4 max-w-3xl w-full mx-auto">
        {notice && (
          <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-600 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {/* @username Search Results */}
        {isSearching && (
          <section className="space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
              Search Results {searching ? '· Searching...' : `(${searchResults.length})`}
            </p>
            {lookupRateLimitedUntilMs && lookupRateLimitedUntilMs > Date.now() && (
              <div className="rounded-2xl px-3.5 py-2.5 bg-amber-500/15 border border-amber-400/30 text-xs text-amber-600 dark:text-amber-300">
                Exact @username lookup paused briefly (anti-scraping limit). Wait ~{Math.max(1, Math.ceil((lookupRateLimitedUntilMs - Date.now()) / 1000))}s.
              </div>
            )}
            {!searching && searchResults.length === 0 ? (
              <div className="rounded-3xl p-6 text-center cipher-glass-surface">
                <p className="text-sm font-semibold">No @username found</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enter the complete, exact @username spelling. Directory scraping is disabled.
                </p>
              </div>
            ) : (
              searchResults.map((person) => {
                const isContact = acceptedContactIds.has(person.uid);
                const isSent = pendingOutgoingToSet.has(person.uid);
                const incomingReq = pendingIncomingFromMap[person.uid];
                const visibleDp = getEffectiveAvatarUrl(
                  person,
                  uid,
                  acceptedContactIds,
                  blockedIds
                );

                return (
                  <div
                    key={person.uid}
                    className="p-4 rounded-[22px] cipher-glass-surface flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => !isDecoyActive && setDpModalUser(person)}
                        className="rounded-full cursor-pointer shrink-0"
                        aria-label={`View ${formatHandle(person)} photo`}
                      >
                        <Avatar
                          name={formatHandle(person)}
                          photoURL={visibleDp}
                          size="md"
                        />
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {formatHandle(person)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {person.about || 'CipherChat Member'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isContact ? (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const cid = await startDirectChat(person);
                              onOpenChat(cid);
                            } catch (err) {
                              setNotice(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to open chat.'
                              );
                            }
                          }}
                          className="cipher-press min-h-[38px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Cipher
                        </button>
                      ) : incomingReq ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await respondToContactRequest(
                              incomingReq,
                              'accepted'
                            );
                            setNotice(
                              `${formatHandle(person)} added to Contacts.`
                            );
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept
                        </button>
                      ) : isSent ? (
                        <span className="min-h-[38px] px-3 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-medium text-slate-500 dark:text-slate-300 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await sendContactRequest(person);
                            setNotice(
                              `Contact request sent to ${formatHandle(person)}.`
                            );
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* Incoming & Outgoing Contact Requests */}
        {(pendingIncoming.length > 0 || pendingOutgoing.length > 0) && (
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
              Requests ({pendingIncoming.length})
            </h2>

            {pendingIncoming.map((req) => {
              const sender = usersMap[req.fromUid];
              const handle = sender?.username
                ? `@${sender.username}`
                : `@${req.fromUsername}`;
              const visibleDp = getEffectiveAvatarUrl(
                sender || {
                  uid: req.fromUid,
                  photoURL: req.fromPhoto,
                  dpPrivacy: 'everyone',
                },
                uid,
                acceptedContactIds,
                blockedIds
              );
              return (
                <div
                  key={req.id}
                  className="p-4 rounded-[22px] cipher-glass-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={handle} photoURL={visibleDp} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{handle}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Sent you a Contact Request
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await respondToContactRequest(req, 'accepted');
                        setNotice(`${handle} added to your Contacts.`);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => respondToContactRequest(req, 'declined')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}

            {pendingOutgoing.map((req) => {
              const target = usersMap[req.toUid];
              const handle = target?.username
                ? `@${target.username}`
                : `@${req.toUsername}`;
              const visibleDp = getEffectiveAvatarUrl(
                target || {
                  uid: req.toUid,
                  photoURL: req.toPhoto,
                  dpPrivacy: 'everyone',
                },
                uid,
                acceptedContactIds,
                blockedIds
              );
              return (
                <div
                  key={req.id}
                  className="p-3.5 rounded-[20px] cipher-glass-surface flex items-center justify-between gap-3 opacity-85"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={handle} photoURL={visibleDp} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{handle}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Contact request sent
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => respondToContactRequest(req, 'declined')}
                    className="text-xs text-rose-400 hover:underline px-2 py-1 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              );
            })}
          </section>
        )}

        {/* Mutual Contacts */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
            My Circles ({acceptedContacts.length})
          </h2>

          {acceptedContacts.length === 0 ? (
            <div className="rounded-3xl p-8 text-center cipher-glass-surface">
              <ShieldCheck className="w-8 h-8 mx-auto text-emerald-400 mb-2" />
              <p className="text-sm font-semibold">No Circles Yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Search by <span className="font-semibold">@username</span> above and send a Contact Request to connect and chat.
              </p>
            </div>
          ) : (
            acceptedContacts.map((person) => {
              const inCircle = closeCircleSet.has(person.uid);
              const visibleDp = getEffectiveAvatarUrl(
                person,
                uid,
                acceptedContactIds,
                blockedIds
              );
              const pulse = resolveUserPulse({
                target: person,
                myPublicUser,
                viewerUid: uid,
                acceptedContactIds,
                blockedIds,
              });

              return (
                <div
                  key={person.uid}
                  className="cipher-scroll-row p-4 rounded-[22px] cipher-glass-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => !isDecoyActive && setDpModalUser(person)}
                      className="rounded-full cursor-pointer shrink-0"
                      aria-label={`View ${formatHandle(person)} photo`}
                    >
                      <Avatar
                        name={formatHandle(person)}
                        photoURL={visibleDp}
                        size="md"
                        pulse={pulse.status}
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {formatHandle(person, contactNicknames)}
                        </p>
                        <span
                          className={`font-mono-tabular text-[11px] shrink-0 ${
                            pulse.status === 'live'
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          · {pulse.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {person.about || 'CipherChat Contact'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const cid = await startDirectChat(person);
                          onOpenChat(cid);
                        } catch (err) {
                          setNotice(
                            err instanceof Error
                              ? err.message
                              : 'Unable to open chat.'
                          );
                        }
                      }}
                      className="cipher-press min-h-[38px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Cipher
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCloseCircle(person.uid)}
                      className={`cipher-press min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center cursor-pointer ${
                        inCircle
                          ? 'bg-cyan-500/20 text-cyan-400'
                          : 'bg-black/5 dark:bg-white/10 text-slate-400'
                      }`}
                      title="Toggle Close Circle (Echoes)"
                      aria-label="Toggle Close Circle"
                    >
                      <Star
                        className={`w-4 h-4 ${inCircle ? 'fill-current' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => blockUser(person.uid)}
                      className="cipher-press min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center gap-1 bg-rose-500/12 text-rose-500 dark:text-rose-300 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Block
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>

      <FullscreenDpModal
        open={Boolean(dpModalUser)}
        user={dpModalUser}
        onClose={() => setDpModalUser(null)}
      />
    </div>
  );
};
