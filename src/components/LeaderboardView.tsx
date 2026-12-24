import { Trophy } from 'lucide-react';
import { formatUZS } from '../lib/catalog';
import { PlayerProfile } from '../types';

interface LeaderboardViewProps {
  profiles: PlayerProfile[];
  loading: boolean;
}

export function LeaderboardView({ profiles, loading }: LeaderboardViewProps) {
  const sortedProfiles = [...profiles].sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Top Donate
        </h1>
        <p className="mt-2 text-sm sm:text-base text-white/65 max-w-2xl">
          Sayt bo'yicha eng ko'p donate qilgan haqiqiy o'yinchilar reytingi. Sun'iy botlar yo'q.
        </p>
      </div>

      {!loading && sortedProfiles.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {sortedProfiles.slice(0, 3).map((player, index) => {
            const medalColors = ['text-amber-300', 'text-slate-200', 'text-orange-300'];
            return (
              <div
                key={player.uid}
                className="glass-panel rounded-2xl p-5 flex items-center gap-4"
              >
                <div className={`font-mono text-2xl font-bold tabular-nums w-9 shrink-0 ${medalColors[index]}`}>
                  #{index + 1}
                </div>
                {player.avatarUrl ? (
                  <img
                    src={player.avatarUrl}
                    alt={player.nickname}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover bg-black/40 border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/25 flex items-center justify-center text-amber-200 font-bold shrink-0">
                    {player.nickname.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-white truncate">{player.nickname}</p>
                  <p
                    className={`text-xs ${
                      player.rank === 'ADMIN' ? 'text-rose-300 font-bold' : 'text-white/55'
                    }`}
                  >
                    {player.rank === 'ADMIN'
                      ? 'ADMIN'
                      : player.rank === 'PLAYER'
                      ? 'Oddiy o\'yinchi'
                      : `${player.rank} Rank`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {formatUZS(player.totalSpent)}
                  </p>
                  <p className="text-[11px] text-white/45">Donate</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : sortedProfiles.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <Trophy className="w-10 h-10 text-white/30 mx-auto" />
            <h2 className="text-lg font-semibold text-white">Hozircha o'yinchilar yo'q</h2>
            <p className="text-sm text-white/60 max-w-md mx-auto">
              Birinchi bo'lib ro'yxatdan o'ting va INFERNO SMP Top Donate jadvalining eng
              yuqorisidan joy oling.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-white/55">
                  <th className="py-3.5 px-5 font-medium w-16">O'rin</th>
                  <th className="py-3.5 px-5 font-medium">O'yinchi</th>
                  <th className="py-3.5 px-5 font-medium">Rank</th>
                  <th className="py-3.5 px-5 font-medium text-right">Jami donate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {sortedProfiles.map((player, index) => (
                  <tr key={player.uid} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-3.5 px-5 font-mono text-white/70 tabular-nums">
                      #{index + 1}
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3 min-w-[160px]">
                        {player.avatarUrl ? (
                          <img
                            src={player.avatarUrl}
                            alt={player.nickname}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover bg-black/40 border border-white/12 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold text-amber-200 shrink-0">
                            {player.nickname.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <span className="font-semibold text-white truncate">
                          {player.nickname}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <span
                        className={
                          player.rank === 'ADMIN'
                            ? 'text-rose-300 font-bold tracking-wide'
                            : player.rank === 'ACE+'
                            ? 'text-amber-300 font-semibold'
                            : player.rank === 'ACE'
                            ? 'text-purple-300 font-semibold'
                            : 'text-white/55'
                        }
                      >
                        {player.rank === 'PLAYER' ? 'Oddiy' : player.rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-amber-300 tabular-nums whitespace-nowrap">
                      {formatUZS(player.totalSpent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
