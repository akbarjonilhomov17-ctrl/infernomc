import { CatalogItem } from '../types';

interface PackageVisualProps {
  item: CatalogItem;
}

/**
 * Renders a unique Minecraft-styled visual for every store package.
 * Uses dedicated generated renders for 9 items and bespoke voxel crystal
 * SVG/CSS compositions for the 5 000 and 50 000 shard tiers so zero images repeat.
 */
export function PackageVisual({ item }: PackageVisualProps) {
  if (item.visualKey === 'shards_5k') {
    return (
      <div className="w-full h-full relative overflow-hidden bg-[radial-gradient(ellipse_at_center,#10382e_0%,#091614_55%,#050a0c_100%)] flex items-center justify-center">
        {/* Subtle voxel floor grid */}
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(52,211,153,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(52,211,153,0.18) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
            transform: 'perspective(380px) rotateX(62deg) translateY(38%) scale(1.4)',
          }}
        />
        {/* Ambient emerald-cyan halo */}
        <div className="absolute w-44 h-44 rounded-full bg-emerald-400/20 blur-3xl" />

        <svg
          viewBox="0 0 280 200"
          className="relative z-10 w-full h-full max-w-[300px] drop-shadow-[0_18px_32px_rgba(16,185,129,0.28)]"
          aria-label={item.name}
        >
          {/* Mossy stone voxel pedestal */}
          <polygon points="140,128 214,154 140,180 66,154" fill="#1e2928" stroke="#34d399" strokeOpacity="0.35" strokeWidth="1.5" />
          <polygon points="66,154 140,180 140,196 66,170" fill="#111817" />
          <polygon points="214,154 140,180 140,196 214,170" fill="#182221" />

          {/* Left voxel shard crystal */}
          <g transform="translate(86,62)">
            <polygon points="20,0 38,28 20,76 2,28" fill="#10b981" opacity="0.88" />
            <polygon points="20,0 38,28 20,40" fill="#6ee7b7" />
            <polygon points="20,0 20,40 2,28" fill="#34d399" />
            <polygon points="20,40 38,28 20,76" fill="#047857" />
          </g>

          {/* Right voxel shard crystal */}
          <g transform="translate(156,66)">
            <polygon points="18,0 34,26 18,70 2,26" fill="#14b8a6" opacity="0.9" />
            <polygon points="18,0 34,26 18,38" fill="#99f6e4" />
            <polygon points="18,0 18,38 2,26" fill="#2dd4bf" />
            <polygon points="18,38 34,26 18,70" fill="#0f766e" />
          </g>

          {/* Center tall silver-emerald shard */}
          <g transform="translate(110,24)">
            <polygon points="30,0 56,42 30,118 4,42" fill="#e2e8f0" />
            <polygon points="30,0 56,42 30,56" fill="#f8fafc" />
            <polygon points="30,0 30,56 4,42" fill="#a7f3d0" />
            <polygon points="30,56 56,42 30,118" fill="#64748b" />
            <polygon points="30,56 30,118 4,42" fill="#34d399" opacity="0.72" />
          </g>

          {/* Floating pixel sparkles */}
          <rect x="64" y="46" width="6" height="6" fill="#a7f3d0" opacity="0.9" />
          <rect x="208" y="42" width="5" height="5" fill="#6ee7b7" opacity="0.85" />
          <rect x="192" y="96" width="4" height="4" fill="#f8fafc" opacity="0.8" />
          <rect x="76" y="108" width="5" height="5" fill="#34d399" opacity="0.75" />
          <rect x="136" y="12" width="4" height="4" fill="#f8fafc" opacity="0.9" />
        </svg>
      </div>
    );
  }

  if (item.visualKey === 'shards_50k') {
    return (
      <div className="w-full h-full relative overflow-hidden bg-[radial-gradient(ellipse_at_center,#3b1d0c_0%,#1c0e1f_52%,#07060b_100%)] flex items-center justify-center">
        {/* Gilded voxel floor */}
        <div
          className="absolute inset-0 opacity-28"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(251,191,36,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(251,191,36,0.2) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            transform: 'perspective(360px) rotateX(62deg) translateY(38%) scale(1.4)',
          }}
        />
        <div className="absolute w-52 h-52 rounded-full bg-amber-500/25 blur-3xl" />
        <div className="absolute w-36 h-36 rounded-full bg-purple-500/22 blur-2xl -translate-y-4 translate-x-6" />

        <svg
          viewBox="0 0 280 200"
          className="relative z-10 w-full h-full max-w-[300px] drop-shadow-[0_18px_36px_rgba(245,158,11,0.34)]"
          aria-label={item.name}
        >
          {/* Gilded blackstone altar */}
          <polygon points="140,132 224,158 140,184 56,158" fill="#231c24" stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="1.5" />
          <polygon points="56,158 140,184 140,198 56,172" fill="#130f16" />
          <polygon points="224,158 140,184 140,198 224,172" fill="#1b151e" />

          {/* Back amethyst spire */}
          <g transform="translate(66,42)">
            <polygon points="22,0 42,34 22,94 2,34" fill="#9333ea" />
            <polygon points="22,0 42,34 22,48" fill="#e9d5ff" />
            <polygon points="22,0 22,48 2,34" fill="#c084fc" />
            <polygon points="22,48 42,34 22,94" fill="#581c87" />
          </g>

          {/* Back right ember spire */}
          <g transform="translate(172,46)">
            <polygon points="22,0 42,34 22,90 2,34" fill="#d97706" />
            <polygon points="22,0 42,34 22,46" fill="#fef08a" />
            <polygon points="22,0 22,46 2,34" fill="#fbbf24" />
            <polygon points="22,46 42,34 22,90" fill="#92400e" />
          </g>

          {/* Center twin-crown sovereign gold crystal */}
          <g transform="translate(104,16)">
            <polygon points="36,0 68,46 36,128 4,46" fill="#f59e0b" />
            <polygon points="36,0 68,46 36,62" fill="#fef9c3" />
            <polygon points="36,0 36,62 4,46" fill="#fde047" />
            <polygon points="36,62 68,46 36,128" fill="#b45309" />
            <polygon points="36,62 36,128 4,46" fill="#d97706" />
          </g>

          {/* Small front silver crystals */}
          <polygon points="94,124 106,144 94,158 82,144" fill="#f1f5f9" />
          <polygon points="184,124 196,144 184,158 172,144" fill="#e2e8f0" />

          {/* Rising pixel embers */}
          <rect x="52" y="34" width="6" height="6" fill="#fde047" opacity="0.9" />
          <rect x="218" y="36" width="5" height="5" fill="#fbbf24" opacity="0.85" />
          <rect x="138" y="8" width="5" height="5" fill="#fef9c3" opacity="0.95" />
          <rect x="48" y="96" width="4" height="4" fill="#c084fc" opacity="0.85" />
          <rect x="228" y="94" width="5" height="5" fill="#f59e0b" opacity="0.8" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={item.image}
      alt={item.name}
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover"
    />
  );
}
