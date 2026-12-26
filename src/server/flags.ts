import type { Tx } from "../lib/db";
/** Everything is on unless the platform admin turns it off for a gym. */
export const FLAGS = { food: "Food plans", classes: "Classes", board: "Leaderboard" } as const;
export type Flag = keyof typeof FLAGS;
export const offFlags = async (tx: Tx) => (await tx.query("SELECT key FROM feature_flags WHERE NOT enabled")).rows.map((r) => r.key as Flag);
