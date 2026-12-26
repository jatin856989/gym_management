import type { Muscle } from "../data/exercises";
/** Front and back figures. Brighter red means more sets for that muscle. */
export function BodyMap({ sets, className = "" }: { sets: Partial<Record<Muscle, number>>; className?: string }) {
  const c = (m: Muscle) => { const n = sets[m] ?? 0; return n === 0 ? "#3a3e44" : n < 5 ? "#8c3a34" : n < 10 ? "#c2392e" : "#ff4b3c"; };
  const N = "#282b2f", E = (cx: number, cy: number, rx: number, ry: number, fill: string, r = 0) => <><ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} transform={`rotate(${r} ${cx} ${cy})`} /><ellipse cx={120 - cx} cy={cy} rx={rx} ry={ry} fill={fill} transform={`rotate(${-r} ${120 - cx} ${cy})`} /></>;
  const limbs = <><circle cx="60" cy="15" r="11" fill={N} /><rect x="54" y="24" width="12" height="13" fill={N} /><path d="M44 38h32l4 20-6 42 4 18H42l4-18-6-42z" fill={N} />{E(21, 104, 6, 17, N, 8)}{E(17, 126, 5, 6, N)}{E(47, 214, 8, 4, N)}</>;
  const trained = Object.entries(sets).filter(([, n]) => n).map(([m]) => m);
  return <svg viewBox="0 0 250 222" className={className} role="img" aria-label={trained.length ? `Muscles worked: ${trained.join(", ")}` : "No muscles worked yet"}>
    <g>{limbs}{E(35, 47, 10, 9, c("Shoulders"))}{E(28, 71, 7, 15, c("Biceps"), 8)}<path d="M58.500 42v24q-14 4-17-8-1-12 6-16zM61.500 42v24q14 4 17-8 1-12-6-16z" fill={c("Chest")} />
      {[70, 81, 92].map((y) => <g key={y} fill={c("Core")}><rect x="48" y={y} width="11" height="9.500" rx="3" /><rect x="61" y={y} width="11" height="9.500" rx="3" /></g>)}{E(48, 142, 11, 29, c("Quads"), 2)}{E(47, 190, 7, 20, c("Calves"))}</g>
    <g transform="translate(130 0)">{limbs}{E(35, 47, 10, 9, c("Shoulders"))}{E(28, 71, 7, 15, c("Triceps"), 8)}<path d="M58.500 36v58l-10-6-8-30 4-16zM61.500 36v58l10-6 8-30-4-16z" fill={c("Back")} />{E(49, 111, 11, 11, c("Glutes"))}{E(48, 147, 10, 24, c("Hamstrings"), 2)}{E(47, 190, 8, 19, c("Calves"))}</g></svg>;
}
