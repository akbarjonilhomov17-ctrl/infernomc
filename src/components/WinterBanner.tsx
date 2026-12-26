import { useEffect, useState } from 'react';
import { Snowflake, Sparkles } from 'lucide-react';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  arrived: boolean;
}

const TARGET_NEW_YEAR = new Date('2027-01-01T00:00:00').getTime();

function computeTimeLeft(): TimeLeft {
  const diff = TARGET_NEW_YEAR - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, arrived: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, arrived: false };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function WinterBanner() {
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(computeTimeLeft);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft(computeTimeLeft());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section
      aria-label="Qishki Event — Yangi Yil 2027"
      className="relative overflow-hidden rounded-2xl border border-sky-300/30 bg-gradient-to-r from-sky-950/65 via-[#101828]/70 to-indigo-950/60 backdrop-blur-xl p-5 sm:p-6 shadow-[0_18px_45px_-20px_rgba(56,189,248,0.35)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-sky-400/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-12 -left-10 w-44 h-44 rounded-full bg-amber-300/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-400/15 border border-sky-300/30 flex items-center justify-center shrink-0">
            <Snowflake className="w-5 h-5 text-sky-200" />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wide text-sky-200/90 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Qishki Event · Yangi Yil 2027</span>
            </p>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-white tracking-tight">
              {timeLeft.arrived
                ? 'Yangi 2027 yilingiz muborak bo\'lsin!'
                : 'Bayramona muhit va qor yog\'ishi faol'}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-sky-100/70">
              {timeLeft.arrived
                ? 'INFERNO SMP jamoasi sizga yangi yilda yorqin g\'alabalar tilaydi.'
                : 'Qor va bayram bezaklarini istalgan payt Kabinet bo\'limidan yoqib yoki o\'chirib qo\'yishingiz mumkin.'}
            </p>
          </div>
        </div>

        {!timeLeft.arrived && (
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3 shrink-0">
            {[
              { label: 'Kun', value: pad2(timeLeft.days) },
              { label: 'Soat', value: pad2(timeLeft.hours) },
              { label: 'Daqiqa', value: pad2(timeLeft.minutes) },
              { label: 'Soniya', value: pad2(timeLeft.seconds) },
            ].map((unit) => (
              <div
                key={unit.label}
                className="min-w-[60px] sm:min-w-[68px] rounded-xl bg-white/[0.06] border border-sky-200/20 px-2.5 py-2 text-center"
              >
                <p className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums leading-none">
                  {unit.value}
                </p>
                <p className="mt-1 text-[10px] text-sky-200/75 font-medium">
                  {unit.label}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
