import {
  BookOpen, Briefcase, Camera, ChartColumn, Cloud, Code2, CreditCard, Database, Folder, Gamepad2, Globe, Heart, Landmark, Link2, Lock,
  Notebook, Package, Palette, Puzzle, Rocket, Server, Shield, ShoppingCart, Smartphone, FlaskConical, Users, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import { FileImg } from "./file-img";
import { PROJECT_COLOR_CLASSES } from "./ui/primitives";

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

/** An uploaded logo is stored in `icon` as "img:<file id>". */
export const LOGO_PREFIX = "img:";
export const logoId = (value?: string | null) => (value?.startsWith(LOGO_PREFIX) ? value.slice(LOGO_PREFIX.length) : null);

/** The soft tile behind a project's icon, tinted with the project's colour (neutral when it has none). */
export const projectTile = (color?: string | null) => PROJECT_COLOR_CLASSES[color ?? ""]?.soft ?? "bg-fg/[0.05]";

/** `color`: the project's colour (Edit project → Color) tints the icon; uploaded logos keep their own colours. */
export function ProjectIcon({
  value,
  size = 16,
  strokeWidth = 1.8,
  className,
  style,
  color,
}: {
  value?: string | null;
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: React.CSSProperties;
  color?: string | null;
}) {
  const logo = logoId(value);
  if (logo)
    return (
      <FileImg
        id={logo}
        alt=""
        aria-hidden
        draggable={false}
        decoding="async"
        width={size}
        height={size}
        className={`shrink-0 select-none object-cover ${className ?? ""}`}
        style={{ width: size, height: size, borderRadius: Math.max(3, Math.round(size * 0.24)) }}
      />
    );
  const Icon = PROJECT_ICONS[iconKey(value)];
  return <Icon size={size} strokeWidth={strokeWidth} className={clsx(className, PROJECT_COLOR_CLASSES[color ?? ""]?.text)} style={style} aria-hidden />;
}
