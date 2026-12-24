import { useEffect, useState } from 'react';
import { ASSETS } from '../lib/catalog';

interface MinecraftLoaderProps {
  ready: boolean;
  onFinish: () => void;
}

const STAGES = [
  { pct: 18, label: 'Dunyoni yuklash...' },
  { pct: 46, label: 'Resurslar tekshirilmoqda...' },
  { pct: 74, label: 'Server ma\'lumotlari olinmoqda...' },
  { pct: 92, label: 'Shaxsiy kabinet tayyorlanmoqda...' },
];

export function MinecraftLoader({ ready, onFinish }: MinecraftLoaderProps) {
  const [progress, setProgress] = useState(12);
  const [stageIdx, setStageIdx] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const timers: number[] = [];
    timers.push(
      window.setTimeout(() => {
        setProgress(46);
        setStageIdx(1);
      }, 280),
      window.setTimeout(() => {
        setProgress(74);
        setStageIdx(2);
      }, 620),
      window.setTimeout(() => {
        setProgress(92);
        setStageIdx(3);
      }, 980)
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const t1 = window.setTimeout(() => {
      setProgress(100);
    }, 1050);
    const t2 = window.setTimeout(() => {
      setFading(true);
    }, 1350);
    const t3 = window.setTimeout(() => {
      onFinish();
    }, 1720);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [ready, onFinish]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center mc-obsidian-bg transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-live="polite"
      aria-label="Yuklanmoqda"
    >
      {/* Subtle fiery ambient radial glow behind logo */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 45%, rgba(217,119,6,0.18) 0%, rgba(12,10,16,0.92) 70%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center px-6 max-w-md w-full">
        {/* Official INFERNO SMP logo */}
        <div className="mb-8 w-40 h-40 sm:w-44 sm:h-44 rounded-3xl overflow-hidden shadow-[0_20px_60px_rgba(245,158,11,0.35)] border-2 border-amber-400/50 bg-[#fbbf24]">
          <img
            src={ASSETS.logo}
            alt="INFERNO SMP"
            referrerPolicy="no-referrer"
            className="w-full h-full block object-cover"
          />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-6">
          INFERNO SMP
        </h1>

        {/* Minecraft-style block progress track */}
        <div className="w-full mc-progress-track p-1">
          <div
            className="h-5 mc-progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-4 w-full flex items-center justify-between text-xs sm:text-sm font-mono text-amber-100/80">
          <span>{progress === 100 ? 'Tayyor!' : STAGES[stageIdx].label}</span>
          <span className="tabular-nums text-amber-300">{progress}%</span>
        </div>

        <p className="mt-6 text-xs text-white/45 text-center">
          Maslahat: rank, kalit va shardlarni do'kon bo'limidan chek orqali sotib olishingiz mumkin.
        </p>
      </div>
    </div>
  );
}
