export default function Loading() {
  return <div role="status" aria-label="Loading" className="animate-pulse space-y-4"><div className="h-8 w-40 rounded bg-rubber" />{[1, 2, 3, 4].map((i) => <div key={i} className="h-20 rounded-xl bg-rubber" />)}</div>;
}
