/**
 * The Elite mark (utils/elite.js: 100k+ damage in one match, after the fusion
 * split): the word on the league's orange, the share cards' own tag, so a
 * pasted card and the app mark an Elite the same way. Used by the share
 * cards, the Match page's team tables and the Performances table
 * (2026-12-09, decided with the share cards).
 */
export const ELITE_COLOR = '#f97316';
const ELITE_INK = '#1c0d02';

export default function EliteTag({ className = '', title = '100k+ damage in one match' }) {
  return (
    <span title={title}
      className={`inline-flex h-[15px] flex-none items-center rounded-[4px] px-1.5 text-[9.5px] font-extrabold uppercase leading-none tracking-[.14em] ${className}`}
      style={{ background: ELITE_COLOR, color: ELITE_INK }}>
      Elite
    </span>
  );
}
