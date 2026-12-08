import {
  Globe2,
  BookOpenCheck,
  Sparkles,
  Laptop,
  Compass,
  Layers,
  GraduationCap,
} from 'lucide-react';

export const DESIGNER_THEMES = [
  {
    key: 'mint',
    name: 'Emerald Mint',
    hex: '#2EC985',
    gradient: 'from-emerald-400 via-emerald-500 to-teal-500',
    iconBg: 'bg-gradient-to-br from-emerald-400 to-teal-500',
    softBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
    bar: 'bg-emerald-500',
    Icon: Globe2,
  },
  {
    key: 'indigo',
    name: 'Soft Indigo',
    hex: '#6366F1',
    gradient: 'from-indigo-400 via-indigo-500 to-violet-500',
    iconBg: 'bg-gradient-to-br from-indigo-400 to-violet-500',
    softBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/60',
    bar: 'bg-indigo-500',
    Icon: BookOpenCheck,
  },
  {
    key: 'sky',
    name: 'Ocean Sky',
    hex: '#0EA5E9',
    gradient: 'from-sky-400 via-blue-500 to-indigo-500',
    iconBg: 'bg-gradient-to-br from-sky-400 to-blue-600',
    softBg: 'bg-sky-50 text-sky-700 border-sky-200/60',
    bar: 'bg-sky-500',
    Icon: Laptop,
  },
  {
    key: 'coral',
    name: 'Warm Coral',
    hex: '#F97316',
    gradient: 'from-amber-400 via-orange-500 to-rose-400',
    iconBg: 'bg-gradient-to-br from-amber-400 to-orange-500',
    softBg: 'bg-orange-50 text-orange-700 border-orange-200/60',
    bar: 'bg-orange-500',
    Icon: Sparkles,
  },
  {
    key: 'violet',
    name: 'Lavender Plum',
    hex: '#9333EA',
    gradient: 'from-fuchsia-400 via-purple-500 to-indigo-500',
    iconBg: 'bg-gradient-to-br from-purple-400 to-fuchsia-600',
    softBg: 'bg-purple-50 text-purple-700 border-purple-200/60',
    bar: 'bg-purple-500',
    Icon: Layers,
  },
  {
    key: 'teal',
    name: 'Lagoon Teal',
    hex: '#14B8A6',
    gradient: 'from-teal-400 via-cyan-500 to-sky-500',
    iconBg: 'bg-gradient-to-br from-teal-400 to-cyan-600',
    softBg: 'bg-teal-50 text-teal-700 border-teal-200/60',
    bar: 'bg-teal-500',
    Icon: Compass,
  },
  {
    key: 'rose',
    name: 'Berry Rose',
    hex: '#F43F5E',
    gradient: 'from-rose-400 via-pink-500 to-purple-500',
    iconBg: 'bg-gradient-to-br from-rose-400 to-pink-600',
    softBg: 'bg-rose-50 text-rose-700 border-rose-200/60',
    bar: 'bg-rose-500',
    Icon: GraduationCap,
  },
];

// Legacy harsh hex codes from old PHP database are intentionally overridden
const LEGACY_HARSH_COLORS = new Set(['#5900ff', '#ff0000', '#99ff00', '#6f42c1']);

export function getCourseTheme(cls, fallbackIdx = 0) {
  const rawHex = String(cls?.theme_color || '').toLowerCase();
  if (rawHex && !LEGACY_HARSH_COLORS.has(rawHex)) {
    const matched = DESIGNER_THEMES.find((t) => t.hex.toLowerCase() === rawHex);
    if (matched) return matched;
  }
  const seed = Number(cls?.id || fallbackIdx);
  return DESIGNER_THEMES[Math.abs(seed) % DESIGNER_THEMES.length];
}
