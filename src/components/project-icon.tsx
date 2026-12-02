import {
  BookOpen, Briefcase, Camera, ChartColumn, Cloud, Code2, CreditCard, Database, Folder, Gamepad2, Globe, Heart, Landmark, Link2, Lock,
  Notebook, Package, Palette, Puzzle, Rocket, Server, Shield, ShoppingCart, Smartphone, FlaskConical, Users, Wrench, Zap, type LucideIcon,
} from "lucide-react";

/** Project icons are SVG (lucide) keys. Older projects stored emoji — those are mapped to the closest icon. */
export const PROJECT_ICONS: Record<string, LucideIcon> = {
  folder: Folder, rocket: Rocket, link: Link2, briefcase: Briefcase, puzzle: Puzzle, wrench: Wrench, chart: ChartColumn,
  card: CreditCard, bank: Landmark, cart: ShoppingCart, phone: Smartphone, globe: Globe, palette: Palette, flask: FlaskConical,
  package: Package, zap: Zap, lock: Lock, notebook: Notebook, code: Code2, server: Server, database: Database, cloud: Cloud,
  shield: Shield, users: Users, book: BookOpen, camera: Camera, game: Gamepad2, heart: Heart,
};
export const PROJECT_ICON_KEYS = Object.keys(PROJECT_ICONS);

const LEGACY: Record<string, string> = {
  "📁": "folder", "🚀": "rocket", "🔗": "link", "💼": "briefcase", "🧩": "puzzle", "🛠️": "wrench", "🛠": "wrench", "📊": "chart",
  "💳": "card", "🏦": "bank", "🛒": "cart", "📱": "phone", "🌐": "globe", "🎨": "palette", "🧪": "flask", "📦": "package",
  "⚡️": "zap", "⚡": "zap", "🔒": "lock", "📝": "notebook",
};

export const iconKey = (value?: string | null) => (value && PROJECT_ICONS[value] ? value : LEGACY[value ?? ""] ?? "folder");

export function ProjectIcon({ value, size = 16, strokeWidth = 1.8, className, style }: { value?: string | null; size?: number; strokeWidth?: number; className?: string; style?: React.CSSProperties }) {
  const Icon = PROJECT_ICONS[iconKey(value)];
  return <Icon size={size} strokeWidth={strokeWidth} className={className} style={style} aria-hidden />;
}
