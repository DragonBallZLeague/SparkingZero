/**
 * An "Elite": the league's for-fun recognition for a character that deals
 * 100,000 damage or more in one match (the league, 2026-09-30). It is the
 * league's rule, not a tunable.
 *
 * Read from the damage the Match page shows, which carries the fusion rule's
 * half-and-half split (utils/fusionSplit.js), so a marked character's own
 * figure always reads 100k or more. The split decides it in 3 of the 134
 * Elites across all 2,505 matches (2026-09-30).
 */
export const ELITE_DAMAGE = 100000;

export const isElite = damage => Number.isFinite(damage) && damage >= ELITE_DAMAGE;
