// Icon thanh công cụ vẽ, dựng theo mẫu (nét mảnh, khung 28x28)
import type { LucideProps } from 'lucide-react';

const icon = (d: string) => function ToolIcon({ size = 28, ...p }: LucideProps) {
  return <svg {...p} width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
};
const dot = (x: number, y: number, r = 2) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;

export const CrossIcon = icon('M14 2v9M14 17v9M2 14h9M17 14h9');
export const TrendIcon = icon(`${dot(6, 22, 2.5)}${dot(22, 6, 2.5)}M7.8 20.2 20.2 7.8`);
export const FibIcon = icon(`M3 5h22M3 11h18${dot(23, 11)}M7 17h18${dot(5, 17)}M3 23h22`);
export const PatternIcon = icon(`${dot(5, 22)}${dot(7, 6)}${dot(14, 15)}${dot(21, 6)}${dot(23, 22)}M5.3 20 6.7 8M8.4 7.5l4.3 6M15.3 13.5l4.4-6M21.3 8l1.4 12M7 22h14M6.6 20.6l5.8-4.5M15.6 16.1l5.8 4.5`);
export const PositionIcon = icon(`${dot(5, 7)}M7 7h18M3 14h2M8 14h2M13 14h2M18 14h2M23 14h2M3 21h16${dot(21, 21)}M23 21h2`);
export const BrushIcon = icon('M3 21c4 3 8 2 9-2 .7-3-2-5-4-3s-1 6 4 6c3 0 4-2 6-5M13 14l8-9c1.5-1.5 4.5.5 3 3l-8 9c-2 1-4-1-3-3');
export const TextIcon = icon('M6 8V5h16v3M14 5v18M11 23h6');
export const SmileIcon = icon(`${dot(14, 14, 11)}${dot(10, 11, 0.7)}${dot(18, 11, 0.7)}M9 17c2.5 3.5 7.5 3.5 10 0`);
export const RulerIcon = icon('M3 19 19 3l6 6L9 25zM7 15l3 3M10 12l2 2M13 9l3 3M16 6l2 2');
export const ZoomIcon = icon(`${dot(12, 12, 9)}M18.5 18.5 25 25M8 12h8M12 8v8`);
export const MagnetIcon = icon('M6 24V12a8 8 0 0 1 16 0v12h-5V12a3 3 0 0 0-6 0v12zM6 19h5M17 19h5');
export const DrawLockIcon = icon('M4 21l1-5L17 4a2.5 2.5 0 0 1 4 4L10 19zM15 6l4 4M17 19h8v6h-8zM18.5 19v-1.5a2.5 2.5 0 0 1 5 0V19');
export const OpenLockIcon = icon(`M6 13h16v11H6zM9 13V9a5 5 0 0 1 10 0${dot(14, 18.5, 1.3)}`);
export const ClosedLockIcon = icon(`M6 13h16v11H6zM9 13V9a5 5 0 0 1 10 0v4${dot(14, 18.5, 1.3)}`);
export const EyeIcon = icon(`M2 12c3-5 7-7 11-7s8 2 11 7c-3 5-7 7-11 7s-8-2-11-7z${dot(13, 12, 3.5)}M17 25c2.5 0 3-1.5 3-3l4-4 2 2-4 4c-1 1-3 1.5-5 1`);
export const EyeOffIcon = icon(`M2 12c3-5 7-7 11-7s8 2 11 7c-3 5-7 7-11 7s-8-2-11-7zM4 22 23 3`);
export const TrashIcon = icon('M5 7h18M11 7V4h6v3M7 7l1 17h12l1-17M11.5 11v9M16.5 11v9');
export const LayersIcon = icon('M14 3 25 9 14 15 3 9zM3 14l11 6 11-6M3 19l11 6 11-6');
