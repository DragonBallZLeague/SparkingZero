import React, { useMemo, useState } from 'react';
import Portrait from '../../components/Portrait.jsx';
import TierScorePill from '../../components/TierScorePill.jsx';
import { isProvisionalTier, tierMatchCount, fadesThinSamples } from '../../utils/performanceTier.js';
import StatTable from '../../shell/StatTable.jsx';
import { useTableSize } from '../../shell/useMediaQuery.js';
import { ROSTER_COLUMNS, ROSTER_DEFAULT_COLUMNS } from '../teams/teamRows.js';

const fmtInt = v => Math.round(v || 0).toLocaleString('en-US');

/**
 * The Team page's Roster: every character the team fielded, with its score
 * over the matches it played for this team, how often it played each position,
 * damage and efficiency. Win % is last and muted: for one character it mostly
 * reflects the team around it, and here the team is the page.
 *
 * The # is the character's place by score on the team. The TOP 5, whose
 * figures are the team's, have theirs in orange - unless the team fielded no
 * more than five, when all of them count and the mark would say nothing.
 *
 * `rows` are rosterRows(); `top5` the team row's names; `linkFor(name)` opens
 * the character's page. `columnKeys` are the figures a full-width table shows
 * (the Columns menu, ROSTER_COLUMNS in teams/teamRows.js); a phone or tablet
 * keeps its fixed few.
 */
const COLS = ROSTER_COLUMNS.map(c => (c.key === 'matches' ? { ...c, get: r => tierMatchCount(r) } : c));
const col = key => COLS.find(c => c.key === key) || COLS[0];
const byScore = (a, b) => (b.combatPerformanceScore || 0) - (a.combatPerformanceScore || 0);

/** From here every column fits; narrower, the phone layout, with more figures on a tablet. */
const FULL_FROM = 940;

export default function RosterTable({ rows, top5 = [], idFor, linkFor, columnKeys = ROSTER_DEFAULT_COLUMNS }) {
  const size = useTableSize(FULL_FROM);
  const isPhone = size !== 'full'; // the phone layout, on a tablet too
  const [picked, setSort] = useState({ key: 'score', dir: 'desc' });
  // A sort on a column taken away goes back to score.
  const sort = picked.key === 'score' || size !== 'full' || columnKeys.includes(picked.key) ? picked : { key: 'score', dir: 'desc' };
  const onSort = key => setSort(() => ({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' }));
  const sorted = useMemo(() => {
    const sign = sort.dir === 'asc' ? 1 : -1;
    const get = col(sort.key).get;
    // A rate with nothing thrown (null) sorts last either way.
    const v = r => get(r);
    return [...rows].sort((a, b) => {
      const x = v(a), y = v(b);
      if (x === null || y === null) return (x === null) - (y === null) || byScore(a, b);
      return sign * (x - y) || byScore(a, b);
    });
  }, [rows, sort.key, sort.dir]);
  const place = useMemo(() => new Map([...rows].sort(byScore).map((r, i) => [r.name, i + 1])), [rows]);
  const inTop5 = new Set(top5);
  const marks = inTop5.size > 0 && rows.some(r => !inTop5.has(r.name));
  const fade = fadesThinSamples(rows);

  const num = 'text-right text-[14px] text-slate-100 tabular-nums';
  const figure = {
    score: r => <div className="text-right"><TierScorePill score={r.combatPerformanceScore} provisional={fade && isProvisionalTier(r)} /></div>,
    matches: r => <div className={num}>{tierMatchCount(r)}</div>,
    p1: r => <Slot n={r.positions[1]} />,
    p2: r => <Slot n={r.positions[2]} />,
    p3: r => <Slot n={r.positions[3]} />,
    dmg: r => <div className={num}>{fmtInt(r.avgDamage)}</div>,
    eff: r => <div className={num}>{(r.efficiency || 0).toFixed(2)}×</div>,
    win: r => <div className="text-right text-[14px] text-slate-400 tabular-nums">{Math.round(r.winRate || 0)}%</div>,
  };
  const widths = size === 'phone'
    ? { score: '58px', matches: '48px', eff: '50px' }
    : { score: '66px', matches: '64px', p1: '60px', p2: '60px', p3: '60px', dmg: '92px', eff: '80px', win: '56px' };
  const shown = size === 'phone' ? ['score', 'matches', 'eff'].map(col)
    : size === 'tablet' ? ['score', 'matches', 'dmg', 'eff'].map(col)
    : COLS.filter(c => columnKeys.includes(c.key));
  const plain = c => r => { const v = c.get(r); return <div className={num}>{v === null ? '–' : c.fmt(v)}</div>; };
  const columns = [
    {
      key: '#', label: '#', title: 'Place on the team, by score', width: isPhone ? '16px' : '22px', sort: false,
      cell: r => {
        const top = marks && inTop5.has(r.name);
        return (
          <div className={`text-right text-xs tabular-nums ${top ? 'font-bold text-orange-400' : 'text-slate-500'}`}
            title={top ? 'In the top 5: the team figures use this character' : undefined}>
            {place.get(r.name)}
          </div>
        );
      },
    },
    {
      key: 'name', label: `${rows.length} character${rows.length === 1 ? '' : 's'}`, align: 'left', sort: false,
      width: isPhone ? 'minmax(0,1fr)' : 'minmax(200px,1fr)',
      cell: r => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Portrait id={idFor(r.name)} name={r.name} size={34} dim={fade && isProvisionalTier(r)} />
          <span className="font-semibold leading-[1.2] text-slate-50 text-[13px] sm:text-[14px]">{r.name}</span>
        </div>
      ),
    },
    // Plain figures, no bars: a roster is read name by name, not ranked.
    ...shown.map(c => ({ key: c.key, label: c.label, short: c.short, title: c.title, width: widths[c.key] || 'minmax(64px,1fr)', sort: true, cell: figure[c.key] || plain(c) })),
  ];

  return (
    <div>
      <StatTable columns={columns} rows={sorted} rowKey={r => r.name} sort={sort.key} dir={sort.dir} onSort={onSort}
        linkFor={r => linkFor(r.name)} isPhone={isPhone} roomy={columnKeys.length > ROSTER_DEFAULT_COLUMNS.length} />
      <p className="mb-0 mt-2.5 text-xs text-slate-500">
        {marks
          ? <>In <span className="font-bold text-orange-400">orange</span>: the top 5 characters by score that make up the team averages.</>
          : `The team figures are its top 5 by score: all ${rows.length} here.`}
      </p>
    </div>
  );
}

/** A position's count: muted when it never played there. */
function Slot({ n }) {
  return <div className={`text-right text-[14px] tabular-nums ${n ? 'text-slate-100' : 'text-slate-600'}`}>{n || '–'}</div>;
}
