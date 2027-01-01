import { Ban, Lock, Search, Trophy, UserCog } from 'lucide-react';
import type { AdminOverviewData } from '../../types';
import { formatBanExpiryId, isSafeAvatarUrl } from '../../utils/avatar';

type AdminUserRow = AdminOverviewData['users'][number];

interface AdminOverviewSectionProps {
  loading: boolean;
  hasData: boolean;
  userQuery: string;
  onChangeUserQuery: (q: string) => void;
  filteredUsers: AdminUserRow[];
  formatDurationCompact: (sec: number) => string;
  formatDateShort: (ts: number) => string;
  onEditUser: (user: AdminUserRow) => void;
  onManageBan: (user: AdminUserRow, hasActiveBan: boolean) => void;
}

export function AdminOverviewSection({
  loading,
  hasData,
  userQuery,
  onChangeUserQuery,
  filteredUsers,
  formatDurationCompact,
  formatDateShort,
  onEditUser,
  onManageBan,
}: AdminOverviewSectionProps) {
  return (
    <section
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
            Pengguna Terdaftar
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Menampilkan hingga 200 pengguna paling aktif berdasarkan waktu sinkronisasi terakhir.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 sm:w-[240px]">
          <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
          <input
            type="text"
            value={userQuery}
            onChange={(e) => onChangeUserQuery(e.target.value)}
            placeholder="Cari nama atau email..."
            className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
          />
        </div>
      </div>

      {loading && !hasData ? (
        <div className="py-10 text-center text-xs font-semibold text-[var(--ink-muted)]">
          Memuat daftar pengguna...
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--ink-muted)] rounded-2xl border border-dashed border-[var(--border-subtle)]">
          {userQuery ? 'Tidak ada pengguna yang cocok dengan pencarian.' : 'Belum ada pengguna terdaftar.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 pr-3 font-bold">Pengguna</th>
                <th className="py-2.5 px-3 font-bold">Dzikir</th>
                <th className="py-2.5 px-3 font-bold">Murottal</th>
                <th className="py-2.5 px-3 font-bold">Bookmark</th>
                <th className="py-2.5 px-3 font-bold">Aktif Terakhir</th>
                <th className="py-2.5 pl-3 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredUsers.map((u) => {
                const commentBanActive = Number(u.commentBanUntil || 0) > Date.now();
                const dmBanActive = Number(u.dmBanUntil || 0) > Date.now();
                const hasActiveBan = commentBanActive || dmBanActive;
                return (
                  <tr key={u.id} className="hover:bg-[var(--surface)]/60 transition">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5 min-w-[200px]">
                        {isSafeAvatarUrl(u.picture) ? (
                          <img
                            src={u.picture}
                            alt={u.name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-emeraldDeep text-goldLight text-xs font-bold flex items-center justify-center shrink-0">
                            {(u.name || u.email).slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--ink)] truncate">{u.name}</p>
                          <p className="text-[11px] text-[var(--ink-muted)] truncate">{u.email}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-800 dark:text-amber-200 border border-amber-400/40 tabular-nums">
                              <Trophy className="w-2.5 h-2.5" />
                              Lv. {u.level || 1} · {(u.xp || 0).toLocaleString('id-ID')} XP
                            </span>
                            {commentBanActive && (
                              <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                <Ban className="w-2.5 h-2.5" />
                                Komentar: {formatBanExpiryId(u.commentBanUntil)}
                              </span>
                            )}
                            {dmBanActive && (
                              <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                <Lock className="w-2.5 h-2.5" />
                                Inbox: {formatBanExpiryId(u.dmBanUntil)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums">
                      {u.totalDzikir.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums whitespace-nowrap">
                      {formatDurationCompact(u.murotalSeconds)}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums">
                      {u.bookmarkCount}
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                      {formatDateShort(u.lastActiveAt)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditUser(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--ink)] cursor-pointer transition"
                          title="Ubah nama atau reset foto profil"
                        >
                          <UserCog className="w-3 h-3 text-[var(--primary-ink)]" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onManageBan(u, hasActiveBan)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer transition ${
                            hasActiveBan
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                          }`}
                          title="Atur blokir komentar / inbox"
                        >
                          <Ban className="w-3 h-3" />
                          {hasActiveBan ? 'Kelola Blokir' : 'Blokir'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
