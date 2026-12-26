import { useEffect, useRef } from 'react';

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  phase: number;
  sway: number;
  wobbleSpeed: number;
  spin: number;
  spinSpeed: number;
  kind: 'dot' | 'glow' | 'crystal';
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = `rgba(240, 249, 255, ${alpha})`;
  ctx.lineWidth = Math.max(1, size * 0.16);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.58);
    ctx.lineTo(-size * 0.28, -size * 0.82);
    ctx.moveTo(0, -size * 0.58);
    ctx.lineTo(size * 0.28, -size * 0.82);
    ctx.stroke();
  }
  ctx.restore();
}

export function SnowOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let lastTime = performance.now();
    let flakes: Snowflake[] = [];

    const createFlake = (randomY = true): Snowflake => {
      const layer = Math.random();
      const kind: Snowflake['kind'] =
        layer > 0.9 ? 'crystal' : layer > 0.6 ? 'glow' : 'dot';
      const r =
        kind === 'crystal'
          ? 5.5 + Math.random() * 3.5
          : kind === 'glow'
          ? 2.8 + Math.random() * 2.2
          : 1.4 + Math.random() * 1.5;
      const vy =
        kind === 'crystal'
          ? 52 + Math.random() * 28
          : kind === 'glow'
          ? 44 + Math.random() * 28
          : 28 + Math.random() * 24;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -18 - Math.random() * 60,
        r,
        vy,
        vx: -8 + Math.random() * 22,
        alpha:
          kind === 'crystal'
            ? 0.72 + Math.random() * 0.24
            : kind === 'glow'
            ? 0.68 + Math.random() * 0.28
            : 0.45 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        sway: 14 + Math.random() * 24,
        wobbleSpeed: 0.6 + Math.random() * 1.1,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: (Math.random() - 0.5) * 1.4,
        kind,
      };
    };

    const targetCount = () => {
      const areaFactor = Math.round((width * height) / 9200);
      return Math.max(70, Math.min(145, areaFactor));
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const needed = targetCount();
      if (flakes.length < needed) {
        while (flakes.length < needed) flakes.push(createFlake(true));
      } else if (flakes.length > needed) {
        flakes = flakes.slice(0, needed);
      }
    };

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += f.wobbleSpeed * dt;
        f.spin += f.spinSpeed * dt;
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;

        if (f.y > height + 20) {
          flakes[i] = createFlake(false);
          continue;
        }
        if (f.x < -20) f.x = width + 18;
        else if (f.x > width + 20) f.x = -18;

        if (f.kind === 'crystal') {
          drawCrystal(ctx, f.x, f.y, f.r, f.spin, f.alpha);
        } else if (f.kind === 'glow') {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.9);
          grad.addColorStop(0, `rgba(255, 255, 255, ${f.alpha})`);
          grad.addColorStop(0.55, `rgba(224, 242, 254, ${f.alpha * 0.65})`);
          grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 1.9, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(241, 245, 249, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (!rafId && !document.hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        start();
      }
    };

    resize();
    start();

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[35] pointer-events-none select-none"
    />
  );
}
