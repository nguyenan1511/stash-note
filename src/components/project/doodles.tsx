// Hand-drawn SVG doodles for Sketch mode (no emoji). Strokes run through the #sketchy wobble filter.
import type { LucideIcon } from "lucide-react";

type P = { className?: string; color?: string; size?: number; style?: React.CSSProperties };
const ink = "#1f2937";

const S = ({ children, w, h, className, style }: { children: React.ReactNode; w: number; h: number; className?: string; style?: React.CSSProperties }) => (
  <svg viewBox={`0 0 ${w} ${h}`} className={className} style={style} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <g filter="url(#sketchy)">{children}</g>
  </svg>
);

/** Any lucide icon, but wobbly — used for leaf/tile icons. */
export function DoodleIcon({ icon: Icon, size = 16, color = ink, strokeWidth = 1.9, className }: { icon: LucideIcon; size?: number; color?: string; strokeWidth?: number; className?: string }) {
  return <Icon size={size} strokeWidth={strokeWidth} color={color} className={className} style={{ filter: "url(#sketchy)" }} aria-hidden />;
}

export const CurvedArrow = ({ className, color = ink }: P) => (
  <S w={90} h={60} className={className}>
    <path d="M6 50 C 20 44, 34 30, 44 22 S 70 8, 82 10" stroke={color} strokeWidth="2.2" />
    <path d="M70 4 L 83 10 L 72 19" stroke={color} strokeWidth="2.2" />
  </S>
);

export const SmallArrow = ({ className, color = "#ea580c" }: P) => (
  <S w={28} h={14} className={className}>
    <path d="M2 7.5 C 9 6.5, 16 7.8, 24 7" stroke={color} strokeWidth="2" />
    <path d="M19 2.5 L 25 7 L 19 11.5" stroke={color} strokeWidth="2" />
  </S>
);

export const Tick = ({ className, color = "#16a34a" }: P) => (
  <S w={20} h={20} className={className}>
    <path d="M3 11 C 5 12.5, 7 15, 8 16.5 C 10.5 11, 13.5 6.5, 18 3" stroke={color} strokeWidth="2.6" />
  </S>
);

export const CheckBox = ({ className, color = "#16a34a" }: P) => (
  <S w={22} h={22} className={className}>
    <path d="M3 5 C 3 3.8, 4 3, 5 3.2 L 16 3 C 17.2 3, 17.8 3.8, 17.8 5 L 18 17 C 18 18.2, 17.2 19, 16 19 L 5 19.2 C 3.8 19.2, 3 18.4, 3.1 17 Z" stroke={ink} strokeWidth="1.6" />
    <path d="M6 11 C 7.5 12.5, 8.5 14, 9.5 15.5 C 12 10.5, 15 6, 21 1.5" stroke={color} strokeWidth="2.5" />
  </S>
);

export const PaperClip = ({ className }: P) => (
  <S w={30} h={64} className={className}>
    <path d="M20 14 L 20 46 C 20 53, 10 53, 10 46 L 10 10 C 10 3, 25 3, 25 10 L 25 48 C 25 60, 5 60, 5 48 L 5 18" stroke="#6b7280" strokeWidth="2.2" />
  </S>
);

export const Target = ({ className }: P) => (
  <S w={64} h={64} className={className}>
    <circle cx="30" cy="34" r="24" stroke="#b91c1c" strokeWidth="2" fill="#fee2e2" />
    <circle cx="30" cy="34" r="16" stroke="#b91c1c" strokeWidth="2" fill="#fff" />
    <circle cx="30" cy="34" r="8" stroke="#b91c1c" strokeWidth="2" fill="#fca5a5" />
    <path d="M31 33 L 56 8" stroke={ink} strokeWidth="2.2" />
    <path d="M50 6 L 57 7 L 58 14 M 53 4 L 60 4.5 L 60.5 11" stroke={ink} strokeWidth="1.8" />
  </S>
);

export const Bulb = ({ className }: P) => (
  <S w={64} h={70} className={className}>
    <path d="M32 14 C 20 14, 14 23, 15 32 C 16 40, 23 43, 24 50 L 40 50 C 41 43, 48 40, 49 32 C 50 23, 44 14, 32 14 Z" stroke={ink} strokeWidth="2" fill="#fef9c3" />
    <path d="M25 55 L 39 55 M 26 60 L 38 60 M 29 65 L 35 65" stroke={ink} strokeWidth="2" />
    <path d="M28 49 C 28 42, 30 38, 32 34 C 34 38, 36 42, 36 49" stroke="#ca8a04" strokeWidth="1.6" />
    <path d="M32 3 L 32 8 M 12 10 L 16 14 M 52 10 L 48 14 M 4 30 L 9 30 M 55 30 L 60 30" stroke="#eab308" strokeWidth="2.4" />
  </S>
);

export const BooksAndCoffee = ({ className }: P) => (
  <S w={150} h={80} className={className}>
    {/* books */}
    <path d="M8 58 L 74 56 L 76 72 L 10 74 Z" stroke={ink} strokeWidth="1.8" fill="#94a3b8" />
    <path d="M12 42 L 70 40 L 72 56 L 14 58 Z" stroke={ink} strokeWidth="1.8" fill="#cbd5e1" />
    <path d="M18 26 L 66 25 L 68 40 L 20 42 Z" stroke={ink} strokeWidth="1.8" fill="#64748b" />
    <path d="M14 63 L 72 61 M 18 47 L 68 45.5 M 24 31 L 62 30" stroke="#f8fafc" strokeWidth="1.4" />
    {/* cup */}
    <path d="M96 42 L 132 42 C 132 58, 126 70, 114 70 C 102 70, 96 58, 96 42 Z" stroke={ink} strokeWidth="1.8" fill="#fff" />
    <path d="M132 47 C 142 46, 143 59, 130 60" stroke={ink} strokeWidth="1.8" />
    <path d="M92 72 C 104 75, 128 75, 138 71" stroke={ink} strokeWidth="1.6" />
    <path d="M106 36 C 102 30, 110 26, 106 18 M 116 36 C 112 30, 120 26, 116 16 M 126 36 C 122 30, 130 27, 126 20" stroke="#6b7280" strokeWidth="1.5" />
  </S>
);

export const Pin = ({ className }: P) => (
  <S w={24} h={24} className={className}>
    <circle cx="12" cy="8" r="5" stroke={ink} strokeWidth="1.8" fill="#ef4444" />
    <path d="M12 13 L 12 22" stroke={ink} strokeWidth="1.8" />
  </S>
);

export const Padlock = ({ className }: P) => (
  <S w={40} h={44} className={className}>
    <path d="M12 20 L 12 13 C 12 5, 28 5, 28 13 L 28 20" stroke={ink} strokeWidth="2.2" />
    <path d="M7 20 L 33 19 L 34 40 L 6 41 Z" stroke={ink} strokeWidth="2" fill="#fde68a" />
    <circle cx="20" cy="29" r="3" stroke={ink} strokeWidth="1.8" />
    <path d="M20 32 L 20 36" stroke={ink} strokeWidth="1.8" />
  </S>
);

export const Warn = ({ className }: P) => (
  <S w={22} h={20} className={className}>
    <path d="M11 2 L 20 18 L 2 18 Z" stroke="#c2410c" strokeWidth="1.8" fill="#ffedd5" />
    <path d="M11 8 L 11 12.5 M 11 15 L 11 15.3" stroke="#c2410c" strokeWidth="2" />
  </S>
);

/** Laptop frame; the screenshot is laid on top in HTML. */
export const LaptopFrame = ({ className }: P) => (
  <S w={240} h={170} className={className}>
    <path d="M30 10 L 210 8 C 214 8, 216 11, 216 14 L 218 128 L 22 130 L 24 15 C 24 12, 26 10, 30 10 Z" stroke={ink} strokeWidth="2.4" fill="#334155" />
    <path d="M6 132 L 234 130 L 226 152 C 225 156, 222 158, 218 158 L 22 160 C 18 160, 15 158, 14 154 Z" stroke={ink} strokeWidth="2.2" fill="#cbd5e1" />
    <path d="M100 140 L 140 139" stroke={ink} strokeWidth="2" />
  </S>
);

/** Cloud outline that stretches to its box (used behind the summary text and the map root). */
export const CloudShape = ({ className, fill = "#ffffff" }: P & { fill?: string }) => (
  <svg viewBox="0 0 400 220" preserveAspectRatio="none" className={className} aria-hidden>
    <g filter="url(#sketchy)">
      <path
        d="M70 70 C 60 35, 110 15, 140 35 C 160 5, 230 5, 245 38 C 275 15, 335 30, 330 70 C 380 75, 395 135, 350 155 C 360 195, 300 215, 265 190 C 240 220, 170 220, 150 192 C 115 215, 55 200, 60 165 C 15 160, 5 100, 45 90 C 40 80, 55 72, 70 70 Z"
        stroke={ink}
        strokeWidth="2.2"
        fill={fill}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  </svg>
);

export const Pencil = ({ className }: P) => (
  <S w={22} h={22} className={className}>
    <path d="M4 18 L 5 14 L 15 4 L 18 7 L 8 17 Z" stroke={ink} strokeWidth="1.6" fill="#fde68a" />
    <path d="M4 18 L 8 17" stroke={ink} strokeWidth="1.6" />
  </S>
);
