import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Clock,
  Loader2,
  Lock,
  MessageSquare,
  Search,
  Send,
  Shield,
  UserPlus,
  X,
} from 'lucide-react';
import { CHAT_AUTO_DELETE_OPTIONS } from '../data/constants';
import type {
  ChatAutoDeleteOption,
  CloudAuth,
  ConversationSummary,
  DirectMessage,
  PublicUserProfile,
} from '../types';
import { extractApiErrorMessage, formatBanExpiryId, formatRelativeTimeId, isSafeAvatarUrl } from '../utils/avatar';
import {
  fetchConversations,
  fetchDirectMessages,
  searchUsersDirectory,
  sendDirectMessage,
  updateConversationAutoDelete,
} from '../utils/cloudSync';

interface InboxViewProps {
  cloudAuth: CloudAuth;
  initialPeerId?: string | null;
  dmEnabled?: boolean;
  liveDmCounter?: number;
  dmClearedCounter?: number;
  lastIncomingDm?: DirectMessage | null;
  onClearInitialPeer?: () => void;
  onUnreadChange: (counts: { unreadDm: number; unreadNotif: number }) => void;
  onOpenUserProfile: (profile: PublicUserProfile) => void;
  onRequireLogin: () => void;
  onToast: (msg: string) => void;
}

function Avatar({ name, picture, size = 'md' }: { name: string; picture?: string; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'w-8 h-8 text-xs rounded-xl' : 'w-10 h-10 text-sm rounded-xl';
  if (isSafeAvatarUrl(picture)) {
    return (
      <img
        src={picture}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${cls} object-cover border border-[var(--border-subtle)] shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${cls} font-bold flex items-center justify-center shrink-0`}
      style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
    >
      {(name || 'P').trim().slice(0, 1).toUpperCase()}
    </div>
  );
}

export function InboxView({
  cloudAuth,
  initialPeerId,
  dmEnabled = true,
  liveDmCounter = 0,
  dmClearedCounter = 0,
  lastIncomingDm,
  onClearInitialPeer,
  onUnreadChange,
  onOpenUserProfile,
  onRequireLogin,
  onToast,
}: InboxViewProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activePeerId, setActivePeerId] = useState<string>(initialPeerId || '');
  const [activePeer, setActivePeer] = useState<PublicUserProfile | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [serverDmEnabled, setServerDmEnabled] = useState(dmEnabled);
  const [convAutoDelete, setConvAutoDelete] = useState<'default' | ChatAutoDeleteOption>('default');
  const [defaultAutoDelete, setDefaultAutoDelete] = useState<ChatAutoDeleteOption>('off');
  const [autoDeleteSaving, setAutoDeleteSaving] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isAdmin = Boolean(cloudAuth.user?.isAdmin);
  const myId = cloudAuth.user?.id || '';
  const dmBanUntil = Number(cloudAuth.user?.moderation?.dmBanUntil || 0);
  const isDmBanned = !isAdmin && dmBanUntil > Date.now();
  const isLockedForUser = !isAdmin && !serverDmEnabled;

  useEffect(() => {
    setServerDmEnabled(dmEnabled);
  }, [dmEnabled]);

  useEffect(() => {
    if (initialPeerId) {
      setActivePeerId(initialPeerId);
      onClearInitialPeer?.();
    }
  }, [initialPeerId, onClearInitialPeer]);

  const loadConversations = useCallback(async (silent = false) => {
    if (!cloudAuth.token) return;
    if (!silent) setLoadingList(true);
    try {
      const res = await fetchConversations(cloudAuth.token);
      setConversations(res.conversations);
      setServerDmEnabled(res.dmEnabled);
      setDefaultAutoDelete(res.chatAutoDeleteDefault || 'off');
      onUnreadChange({ unreadDm: res.unreadDm, unreadNotif: res.unreadNotif });
    } catch {
      if (!silent) onToast('Gagal memuat daftar pesan.');
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [cloudAuth.token, onUnreadChange, onToast]);

  const loadThread = useCallback(async (peerId: string, silent = false) => {
    if (!cloudAuth.token || !peerId) return;
    if (!silent) setLoadingThread(true);
    try {
      const res = await fetchDirectMessages(cloudAuth.token, peerId);
      setActivePeer(res.peer);
      setMessages(res.messages);
      setServerDmEnabled(res.dmEnabled);
      setConvAutoDelete(res.autoDelete || 'default');
      setDefaultAutoDelete(res.chatAutoDeleteDefault || 'off');
      onUnreadChange({ unreadDm: res.unreadDm, unreadNotif: res.unreadNotif });
      setConversations((prev) =>
        prev.map((c) => (c.peerId === peerId ? { ...c, unreadCount: 0 } : c))
      );
    } catch {
      if (!silent) onToast('Gagal memuat percakapan.');
    } finally {
      if (!silent) setLoadingThread(false);
    }
  }, [cloudAuth.token, onUnreadChange, onToast]);

  useEffect(() => {
    if (!cloudAuth.token) return;
    loadConversations(false);
  }, [cloudAuth.token, loadConversations]);

  useEffect(() => {
    if (!cloudAuth.token || !activePeerId) return;
    loadThread(activePeerId, false);
  }, [cloudAuth.token, activePeerId, loadThread]);

  useEffect(() => {
    if (!dmClearedCounter) return;
    setMessages([]);
    setConversations([]);
  }, [dmClearedCounter]);

  const handleChangeAutoDelete = async (value: 'default' | ChatAutoDeleteOption) => {
    if (!cloudAuth.token || !activePeerId) return;
    setAutoDeleteSaving(true);
    try {
      const res = await updateConversationAutoDelete(cloudAuth.token, activePeerId, value);
      setConvAutoDelete(res.autoDelete);
      setDefaultAutoDelete(res.chatAutoDeleteDefault);
      await loadThread(activePeerId, true);
      const label =
        value === 'default'
          ? `Ikut default (${CHAT_AUTO_DELETE_OPTIONS.find((o) => o.value === res.chatAutoDeleteDefault)?.label || 'Nonaktif'})`
          : CHAT_AUTO_DELETE_OPTIONS.find((o) => o.value === value)?.label || value;
      onToast(`Hapus otomatis chat: ${label}`);
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal mengubah pengaturan hapus otomatis.'));
    } finally {
      setAutoDeleteSaving(false);
    }
  };

  // Real-time incoming DM update
  useEffect(() => {
    if (!liveDmCounter || !lastIncomingDm || !cloudAuth.token) return;
    const isForActive =
      activePeerId &&
      (lastIncomingDm.senderId === activePeerId || lastIncomingDm.recipientId === activePeerId);
    if (isForActive) {
      setMessages((prev) =>
        prev.some((m) => m.id === lastIncomingDm.id) ? prev : [...prev, lastIncomingDm]
      );
      if (lastIncomingDm.senderId === activePeerId) {
        loadThread(activePeerId, true);
      }
    }
    loadConversations(true);
  }, [liveDmCounter, lastIncomingDm, activePeerId, cloudAuth.token, loadThread, loadConversations]);

  // Lightweight polling fallback while Inbox is open (supports Cloudflare Workers)
  useEffect(() => {
    if (!cloudAuth.token) return;
    const timer = window.setInterval(() => {
      loadConversations(true);
      if (activePeerId) loadThread(activePeerId, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [cloudAuth.token, activePeerId, loadConversations, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activePeerId]);

  useEffect(() => {
    if (!searchOpen || !cloudAuth.token) return;
    const t = window.setTimeout(() => {
      setSearching(true);
      searchUsersDirectory(cloudAuth.token, searchQuery)
        .then((users) => setSearchResults(users.filter((u) => u.id !== myId)))
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchOpen, searchQuery, cloudAuth.token, myId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token || !activePeerId) return;
    const content = draft.trim();
    if (!content) return;
    setSending(true);
    try {
      const msg = await sendDirectMessage(cloudAuth.token, activePeerId, content);
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      loadConversations(true);
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      onToast(m && m.length < 160 ? m : 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  if (!cloudAuth.token || !cloudAuth.user) {
    return (
      <div className="animate-inbox-slide-in glass-panel rounded-3xl p-8 text-center max-w-lg mx-auto mt-6 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center mx-auto text-amber-300">
          <MessageSquare className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-[var(--ink)]">Pesan Langsung</h2>
        <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
          Masuk dengan akun Anda untuk berkirim pesan pribadi secara real-time dengan sesama pengguna Lentera Ayat.
        </p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="btn-gold-neu px-6 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
        >
          Masuk Sekarang
        </button>
      </div>
    );
  }

  return (
    <div className="animate-inbox-slide-in space-y-4 max-w-5xl mx-auto">
      {/* Header */}
      <div className="glass-panel rounded-3xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-300/30 flex items-center justify-center text-[var(--primary-ink)]">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--ink)] leading-tight">
              Pesan Langsung
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              Obrolan pribadi antar pengguna secara real-time
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSearchOpen((v) => !v)}
          className="btn-gold-neu px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Chat Baru
        </button>
      </div>

      {/* Lock / Ban Notices */}
      {isLockedForUser && (
        <div className="rounded-2xl px-4 py-3 border border-amber-300/40 bg-amber-500/10 flex items-center gap-3 text-xs text-amber-200">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Fitur pesan langsung sedang dikunci sementara oleh Admin.</span>
        </div>
      )}
      {isDmBanned && (
        <div className="rounded-2xl px-4 py-3 border border-rose-400/45 bg-rose-500/10 flex items-start gap-3 text-xs text-rose-200">
          <Ban className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              Akses pesan langsung Anda dibatasi hingga {formatBanExpiryId(dmBanUntil)}.
            </p>
            {cloudAuth.user.moderation?.banReason && (
              <p className="opacity-85 mt-0.5">
                Alasan: {cloudAuth.user.moderation.banReason}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Search Users Panel */}
      {searchOpen && (
        <div className="animate-notif-slide-in glass-panel rounded-3xl p-4 space-y-3 border border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama pengguna..."
                autoFocus
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/20 border border-[var(--border-subtle)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-amber-300/60"
              />
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="p-2 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
              aria-label="Tutup pencarian"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {searching ? (
            <div className="py-4 flex items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Mencari pengguna...
            </div>
          ) : searchResults.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] text-center py-3">
              Tidak ada pengguna lain ditemukan.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
              {searchResults.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setActivePeerId(u.id);
                    setActivePeer(u);
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-black/15 hover:bg-black/25 border border-transparent hover:border-amber-300/30 text-left transition cursor-pointer"
                >
                  <Avatar name={u.name} picture={u.picture} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[var(--ink)] truncate">
                        {u.name}
                      </span>
                      {u.isAdmin && (
                        <Shield className="w-3 h-3 text-amber-300 shrink-0" />
                      )}
                    </div>
                    <span className="text-[10.5px] text-[var(--ink-muted)]">Mulai chat</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Two-Pane Inbox */}
      <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 min-h-[480px]">
        {/* Conversation List */}
        <section
          className={`glass-panel rounded-3xl p-3 flex flex-col max-h-[68vh] ${
            activePeerId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] px-2 py-2">
            Percakapan ({conversations.length})
          </h2>
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
            {loadingList && conversations.length === 0 ? (
              <div className="py-10 flex flex-col items-center gap-2 text-xs text-[var(--ink-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
                Memuat...
              </div>
            ) : conversations.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1.5">
                <MessageSquare className="w-7 h-7 text-[var(--ink-muted)] opacity-40 mx-auto" />
                <p className="text-xs font-semibold text-[var(--ink)]">Belum ada percakapan</p>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Klik &ldquo;Chat Baru&rdquo; atau ketuk nama pengguna di komentar.
                </p>
              </div>
            ) : (
              conversations.map((c) => {
                const isSelected = c.peerId === activePeerId;
                return (
                  <button
                    key={c.peerId}
                    type="button"
                    onClick={() => setActivePeerId(c.peerId)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-teal-500/20 border border-teal-300/35'
                        : 'bg-black/10 hover:bg-black/20 border border-transparent'
                    }`}
                  >
                    <Avatar name={c.peerName} picture={c.peerPicture} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-[var(--ink)] truncate flex items-center gap-1">
                          {c.peerName}
                          {c.peerIsAdmin && (
                            <Shield className="w-3 h-3 text-amber-300 shrink-0" />
                          )}
                        </span>
                        <span className="text-[10px] text-[var(--ink-muted)] shrink-0">
                          {formatRelativeTimeId(c.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11px] text-[var(--ink-muted)] truncate">
                          {c.lastSenderId === myId ? 'Anda: ' : ''}
                          {c.lastMessage}
                        </p>
                        {c.unreadCount > 0 && (
                          <span className="animate-badge-pulse-amber min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                            {c.unreadCount > 99 ? '99+' : c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Thread Pane */}
        <section
          className={`glass-panel rounded-3xl flex flex-col max-h-[68vh] min-h-[420px] overflow-hidden ${
            activePeerId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activePeerId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageSquare className="w-10 h-10 text-[var(--ink-muted)] opacity-35" />
              <p className="text-sm font-bold text-[var(--ink)]">Pilih Percakapan</p>
              <p className="text-xs text-[var(--ink-muted)] max-w-xs">
                Pilih pengguna dari daftar atau klik tombol &ldquo;Chat Baru&rdquo; untuk memulai pesan langsung.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActivePeerId('')}
                    aria-label="Kembali ke daftar pesan"
                    className="md:hidden p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activePeer) onOpenUserProfile(activePeer);
                    }}
                    className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 cursor-pointer"
                    title="Lihat profil / Laporkan"
                  >
                    <Avatar
                      name={activePeer?.name || 'Pengguna'}
                      picture={activePeer?.picture}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-[var(--ink)] truncate">
                          {activePeer?.name || 'Memuat...'}
                        </span>
                        {activePeer?.isAdmin && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/35">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-[var(--ink-muted)]">
                        Ketuk untuk lihat profil atau laporkan
                      </p>
                    </div>
                  </button>
                </div>

                {/* Per-conversation Auto-delete Selector */}
                <label
                  className="inline-flex items-center gap-1.5 rounded-xl bg-black/20 border border-[var(--border-subtle)] px-2.5 py-1.5 text-[10.5px] font-semibold text-[var(--ink-muted)] shrink-0"
                  title="Atur hapus otomatis pesan di percakapan ini"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <select
                    value={convAutoDelete}
                    disabled={autoDeleteSaving}
                    onChange={(e) =>
                      handleChangeAutoDelete(e.target.value as 'default' | ChatAutoDeleteOption)
                    }
                    aria-label="Hapus otomatis chat"
                    className="bg-transparent text-[var(--ink)] font-bold outline-none cursor-pointer disabled:opacity-60 max-w-[125px]"
                  >
                    <option value="default" className="bg-slate-900 text-white">
                      Default (
                      {CHAT_AUTO_DELETE_OPTIONS.find((o) => o.value === defaultAutoDelete)?.label ||
                        'Nonaktif'}
                      )
                    </option>
                    {CHAT_AUTO_DELETE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-slate-900 text-white">
                        {opt.value === 'off' ? 'Tidak otomatis' : `Hapus ${opt.label}`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {loadingThread && messages.length === 0 ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Memuat pesan...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
                    Belum ada pesan. Sapa dengan salam untuk memulai percakapan.
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === myId;
                    return (
                      <div
                        key={m.id}
                        className={`animate-msg-pop-in flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words ${
                            isMine
                              ? 'bg-gradient-to-br from-teal-600/90 to-emerald-700/90 text-white rounded-br-md'
                              : 'bg-black/25 border border-[var(--border-subtle)] text-[var(--ink)] rounded-bl-md'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{m.content}</p>
                          <p
                            className={`text-[10px] mt-1 ${
                              isMine ? 'text-white/70 text-right' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            {formatRelativeTimeId(m.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-[var(--border-subtle)] flex items-end gap-2 shrink-0"
              >
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.slice(0, 1200))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(e);
                    }
                  }}
                  rows={1}
                  disabled={isLockedForUser || isDmBanned || sending}
                  placeholder={
                    isLockedForUser
                      ? 'Pesan langsung sedang dikunci Admin'
                      : isDmBanned
                        ? 'Akses pesan Anda sedang dibatasi'
                        : 'Tulis pesan... (Enter untuk kirim)'
                  }
                  className="flex-1 resize-none rounded-2xl px-3.5 py-2.5 text-sm bg-black/20 border border-[var(--border-subtle)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-amber-300/60 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending || isLockedForUser || isDmBanned}
                  aria-label="Kirim pesan"
                  className="btn-gold-neu h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
