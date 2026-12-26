import type { SetupType } from '@/lib/opportunities';

// Mỗi icon là hình dạng thu nhỏ của mẫu giá: [nét chính (đậm), nét phụ (nhạt)]
const PATHS: Record<SetupType, [string, string?]> = {
  base:     ['M2 12l2-3 2 3 2-3 2 2 4-8', 'M1.5 7h9'],
  ai:       ['M3 6h10l-3-3M13 10H3l3 3'],
  wyckoff:  ['M1.5 3l2.5 10 2-7 2 6 2-6 1.5 3 3-6'],
  choch:    ['M2 4l3 8 3-6 2 4 4-7', 'M8 6h6'],
  hl:       ['M2 4l3 9 4-8 2 5 3-6', 'M5 6h8'],
  bos:      ['M2 13l4-5 3 2 5-7', 'M2 8h9'],
  double:   ['M2 3l3 10 3-6 3 6 3-10'],
  triple:   ['M1.5 3l2 10 2.25-6L8 13l2.25-6 2.25 6 2-10'],
  round:    ['M2.5 3c0 13 11 13 11 0', 'M2.5 3h11'],
  triangle: ['M2.5 4.5v8.5h11z', 'M7.5 8.5l6-6M9.5 2.5h4v4'],
  wedge:    ['M2 3l3 6 3-3 3 7 3-6', 'M2 2.5l12 6M2 9l10 5'],
};

export default function SetupIcon({ type }: { type: SetupType }) {
  const [main, guide] = PATHS[type];
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="w-5 h-5 shrink-0 rounded bg-violet-100" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {guide && <path d={guide} stroke="#a78bfa" strokeWidth="1.2" />}
      <path d={main} stroke="#6d28d9" strokeWidth="1.6" />
    </svg>
  );
}
