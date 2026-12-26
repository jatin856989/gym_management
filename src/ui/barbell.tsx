const PLATES = [["#e5392c", 84], ["#3b86ea", 84], ["#ffc31f", 70], ["#35b06e", 58], ["#f5f2eb", 46], ["#e5392c", 40], ["#3b86ea", 34]] as const;
/** One pair of plates for each workout finished this week. Empty outlines show what is left. */
export function Barbell({ done, goal }: { done: number; goal: number }) {
  const n = Math.min(Math.max(done, goal), 7);
  const side = (dir: 1 | -1) => PLATES.slice(0, n).map(([color, h], i) => {
    const x = 160 + dir * (42 + i * 15) - 6;
    return i < done
      ? <rect key={i} className="animate-load" style={{ animationDelay: `${i * 90}ms` }} x={x} y={50 - h / 2} width="12" height={h} rx="3" fill={color} />
      : <rect key={i} x={x + 1} y={51 - h / 2} width="10" height={h - 2} rx="3" fill="none" stroke="#5a5f67" strokeWidth="1.5" strokeDasharray="3 3" />;
  });
  return <svg viewBox="0 0 320 100" className="w-full" role="img" aria-label={`${done} of ${goal} workouts done this week`}>
    <rect x="6" y="46" width="308" height="8" rx="4" fill="#a9adb4" /><rect x="120" y="42" width="6" height="16" rx="2" fill="#f5f2eb" /><rect x="194" y="42" width="6" height="16" rx="2" fill="#f5f2eb" />
    {side(1)}{side(-1)}</svg>;
}
