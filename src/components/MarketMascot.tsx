/** Đầu bò / gấu kiểu đa giác: vẽ nửa trái rồi lật sang phải, nửa phải tối hơn để tạo khối. */
type Facet = [points: string, shade: number];

const BULL: { facets: Facet[]; eye: string; dark: string[] } = {
  facets: [
    ['30,34 14,32 5,20 6,3 13,17 22,24 34,27', 4],   // sừng
    ['6,3 13,17 22,24 34,27 24,30 11,24', 3],
    ['30,36 10,40 18,50 33,46', 1],                   // tai
    ['50,26 34,27 30,36 50,44', 3],                   // trán
    ['30,36 33,46 29,58 40,55 50,44', 2],
    ['50,44 40,55 50,66', 4],
    ['29,58 36,73 42,70 40,55', 0],
    ['40,55 42,70 50,66', 2],
    ['36,73 34,84 42,93 50,95 50,80 42,70', 1],       // mõm
    ['42,70 50,66 50,80', 3],
  ],
  eye: '33,48 43,53 35,55',
  dark: ['40,83 45,81 46,87 42,88'],
};

const BEAR: typeof BULL = {
  facets: [
    ['28,26 15,8 6,18 11,36 22,38', 2],               // tai
    ['24,25 16,16 12,22 16,32', 0],
    ['50,18 28,26 34,40 50,34', 3],                   // trán
    ['28,26 22,38 14,56 34,40', 1],
    ['50,34 34,40 44,54 50,50', 4],
    ['34,40 14,56 30,60 44,54', 2],
    ['14,56 8,70 26,74 30,60', 0],                    // má
    ['26,74 38,90 40,72 30,60', 1],
    ['30,60 40,72 50,66 50,50 44,54', 3],             // mõm
    ['40,72 38,90 50,96 50,80', 2],
    ['40,72 50,66 50,80', 4],
  ],
  eye: '31,47 42,52 33,53',
  dark: ['42,67 50,65 50,75 45,73', '50,81 41,86 50,90'],
};

const PALETTE = {
  bull: ['#06603c', '#0a8a53', '#12b56b', '#27d985', '#7df5b8'],
  bear: ['#6d0a22', '#9c1030', '#cf1b3f', '#f0384a', '#ff8088'],
};

export default function MarketMascot({ kind }: { kind: 'bull' | 'bear' }) {
  const { facets, eye, dark } = kind === 'bull' ? BULL : BEAR;
  const colors = PALETTE[kind];
  const half = (right: boolean) => (
    <g transform={right ? 'matrix(-1 0 0 1 100 0)' : undefined}>
      {facets.map(([points, shade]) => {
        const fill = colors[Math.max(0, shade - (right ? 1 : 0))];
        return <polygon key={points} points={points} fill={fill} stroke={fill} strokeWidth="0.5" strokeLinejoin="round" />;
      })}
      {dark.map(points => <polygon key={points} points={points} fill="#140611" />)}
      <polygon points={eye} fill="#fff4b8" style={{ filter: 'drop-shadow(0 0 2px #ffd84d)' }} />
    </g>
  );
  return (
    <svg viewBox="0 0 100 100" className="mx-auto my-1 h-16 w-16" aria-hidden="true" style={{ filter: `drop-shadow(0 0 7px ${colors[3]}99)` }}>
      {half(false)}{half(true)}
    </svg>
  );
}
