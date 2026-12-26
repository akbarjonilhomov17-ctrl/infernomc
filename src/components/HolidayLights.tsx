const BULBS = [
  { x: 40, y: 14, color: '#fbbf24', glow: 'rgba(251,191,36,0.55)', cls: 'holiday-bulb-a' },
  { x: 100, y: 20, color: '#7dd3fc', glow: 'rgba(125,211,252,0.55)', cls: 'holiday-bulb-b' },
  { x: 160, y: 14, color: '#fb7185', glow: 'rgba(251,113,133,0.55)', cls: 'holiday-bulb-c' },
  { x: 220, y: 20, color: '#6ee7b7', glow: 'rgba(110,231,183,0.55)', cls: 'holiday-bulb-a' },
  { x: 280, y: 14, color: '#fde68a', glow: 'rgba(253,230,138,0.55)', cls: 'holiday-bulb-b' },
  { x: 340, y: 20, color: '#38bdf8', glow: 'rgba(56,189,248,0.55)', cls: 'holiday-bulb-c' },
  { x: 400, y: 14, color: '#f43f5e', glow: 'rgba(244,63,94,0.5)', cls: 'holiday-bulb-a' },
  { x: 460, y: 20, color: '#34d399', glow: 'rgba(52,211,153,0.5)', cls: 'holiday-bulb-b' },
  { x: 520, y: 14, color: '#fbbf24', glow: 'rgba(251,191,36,0.55)', cls: 'holiday-bulb-c' },
  { x: 580, y: 20, color: '#7dd3fc', glow: 'rgba(125,211,252,0.55)', cls: 'holiday-bulb-a' },
  { x: 640, y: 14, color: '#fb7185', glow: 'rgba(251,113,133,0.55)', cls: 'holiday-bulb-b' },
  { x: 700, y: 20, color: '#6ee7b7', glow: 'rgba(110,231,183,0.55)', cls: 'holiday-bulb-c' },
  { x: 760, y: 14, color: '#fde68a', glow: 'rgba(253,230,138,0.55)', cls: 'holiday-bulb-a' },
  { x: 820, y: 20, color: '#38bdf8', glow: 'rgba(56,189,248,0.55)', cls: 'holiday-bulb-b' },
  { x: 880, y: 14, color: '#f43f5e', glow: 'rgba(244,63,94,0.5)', cls: 'holiday-bulb-c' },
  { x: 940, y: 20, color: '#34d399', glow: 'rgba(52,211,153,0.5)', cls: 'holiday-bulb-a' },
  { x: 1000, y: 14, color: '#fbbf24', glow: 'rgba(251,191,36,0.55)', cls: 'holiday-bulb-b' },
  { x: 1060, y: 20, color: '#7dd3fc', glow: 'rgba(125,211,252,0.55)', cls: 'holiday-bulb-c' },
  { x: 1120, y: 14, color: '#fb7185', glow: 'rgba(251,113,133,0.55)', cls: 'holiday-bulb-a' },
  { x: 1180, y: 20, color: '#6ee7b7', glow: 'rgba(110,231,183,0.55)', cls: 'holiday-bulb-b' },
  { x: 1240, y: 14, color: '#fde68a', glow: 'rgba(253,230,138,0.55)', cls: 'holiday-bulb-c' },
  { x: 1300, y: 20, color: '#38bdf8', glow: 'rgba(56,189,248,0.55)', cls: 'holiday-bulb-a' },
  { x: 1360, y: 14, color: '#f43f5e', glow: 'rgba(244,63,94,0.5)', cls: 'holiday-bulb-b' },
  { x: 1400, y: 18, color: '#fbbf24', glow: 'rgba(251,191,36,0.55)', cls: 'holiday-bulb-c' },
];

export function HolidayLights() {
  return (
    <div
      aria-hidden="true"
      className="w-full h-8 overflow-hidden pointer-events-none select-none -mt-0.5 relative z-20"
    >
      <svg
        viewBox="0 0 1440 36"
        preserveAspectRatio="xMidYMin slice"
        className="w-full h-full"
        fill="none"
      >
        <path
          d="M0 8 Q 60 22 120 8 T 240 8 T 360 8 T 480 8 T 600 8 T 720 8 T 840 8 T 960 8 T 1080 8 T 1200 8 T 1320 8 T 1440 8"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.25"
        />
        {BULBS.map((b) => (
          <g key={b.x} className={b.cls}>
            <circle cx={b.x} cy={b.y + 4} r="8" fill={b.glow} opacity="0.32" />
            <rect x={b.x - 2} y={b.y - 3} width="4" height="4" rx="1" fill="rgba(226,232,240,0.55)" />
            <ellipse cx={b.x} cy={b.y + 4} rx="3.4" ry="4.5" fill={b.color} />
          </g>
        ))}
      </svg>
    </div>
  );
}
