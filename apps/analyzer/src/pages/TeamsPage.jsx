import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { APPS } from '@szl/ui';
import TeamLogo from '../components/TeamLogo.jsx';
import { useQueryUpdate } from '../shell/useQueryUpdate.js';
import { useTableSize, pickedWidth } from '../shell/useMediaQuery.js';
import StatTable from '../shell/StatTable.jsx';
import ColumnsMenu from '../shell/ColumnsMenu.jsx';
import { readColumns, writeColumns } from './characters/characterRows.js';
import {
  teamStatByKey, readTeamSort, sortTeams,
  TEAM_COLUMNS, TEAM_COLUMN_PRESETS, TEAM_DEFAULT_COLUMNS, teamColumnByKey,
} from './teams/teamRows.js';

/** The two stats a phone shows beside the team. */
/** A phone's two figures, and a tablet's four (below FULL_FROM, where every column fits). */
const PHONE_STATS = ['win', 'eff'];
const TABLET_STATS = ['win', 'dmg', 'eff', 'hp'];
const FULL_FROM = 1080;

/**
 * /teams: one row per team in the scope - logo, name, record, then win %,
 * damage dealt and taken, efficiency, DPS, HP kept, match time, tags and
 * characters used ("Page-by-page review" in the redesign plan). It replaced the
 * expanding team cards. The figures are each team's top 5's, as the league
 * reads them (pages/teams/teamRows.js).
 *
 * The same table as Characters: white numbers over a thin bar that turns
 * green or red only for the top or bottom fifth, a sticky header, and the sort
 * in the URL (`sort`, `dir`). Win % leads and is the default sort, since it
 * is a team measure. A row opens the Team page, through `linkFor(tag)` (null in
 * the Sandbox, where rows are plain).
 */
export default function TeamsPage({ rows: allRows, linkFor, loading }) {
  const [params] = useSearchParams();
  const update = useQueryUpdate();
  const size = useTableSize(FULL_FROM);
  const isPhone = size !== 'full'; // the phone layout, on a tablet too
  const { sort, dir } = readTeamSort(params);
  // The Columns menu's picks, in the link (`cols`), on a desktop.
  const columnKeys = readColumns(params, TEAM_COLUMNS, TEAM_DEFAULT_COLUMNS);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const setColumns = keys => update(p => {
    writeColumns(p, keys, TEAM_COLUMNS, TEAM_DEFAULT_COLUMNS);
    if (sort !== 'name' && sort !== 'win' && !keys.includes(sort)) { p.delete('sort'); p.delete('dir'); }
  });
  const rows = useMemo(() => sortTeams(allRows, { sort, dir }), [allRows, sort, dir]);

  const onSort = key => update(p => {
    const defaultDir = key === 'name' ? 'asc' : 'desc';
    const nextDir = sort === key ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir;
    if (key === 'win' && nextDir === 'desc') { p.delete('sort'); p.delete('dir'); return; }
    p.set('sort', key);
    if (nextDir === defaultDir) p.delete('dir'); else p.set('dir', nextDir);
  });

  if (!allRows.length) {
    return (
      <div className="rounded-[10px] border border-solid border-gray-700 bg-shell-panel px-6 py-8 text-center text-slate-400">
        {loading ? 'Loading match data…' : 'No teams in this scope. Widen the filters above.'}
      </div>
    );
  }

  const stats = size === 'phone' ? PHONE_STATS.map(teamStatByKey) : size === 'tablet' ? TABLET_STATS.map(teamStatByKey) : columnKeys.map(teamColumnByKey);
  const record = r => `${r.wins}–${r.losses}`;
  const columns = [
    ...(isPhone ? [] : [{
      key: '#', label: '#', width: '28px', sort: false,
      cell: (r, i) => <div className="text-right text-xs text-slate-500 tabular-nums">{i + 1}</div>,
    }]),
    {
      // The header carries the count: the page has no control row to hold it.
      key: 'name', label: `${rows.length} team${rows.length === 1 ? '' : 's'}`, align: 'left', sort: true,
      width: isPhone ? 'minmax(0,1fr)' : 'minmax(220px,2fr)',
      cell: r => (
        <div className="flex min-w-0 items-center gap-2.5">
          <TeamLogo tag={r.tag} size={34} />
          <div className="min-w-0">
            <div className="font-semibold leading-[1.2] text-slate-50 text-[13px] sm:text-[14px]">{r.name}</div>
            {isPhone && <div className="mt-0.5 text-xs text-slate-400 tabular-nums">{record(r)}</div>}
          </div>
        </div>
      ),
    },
    ...(isPhone ? [] : [{
      key: 'record', label: 'Record', width: '64px', sort: false,
      cell: r => <div className="text-right text-[14px] text-slate-100 tabular-nums">{record(r)}</div>,
    }]),
    ...stats.map((s, i) => ({ ...s, width: isPhone ? pickedWidth(size, i) : 'minmax(64px,1fr)' })),
  ];

  return (
    <div>
      {!isPhone && (
        <div className="mb-3 flex justify-end">
          <ColumnsMenu columns={TEAM_COLUMNS} selected={columnKeys} presets={TEAM_COLUMN_PRESETS} onChange={setColumns}
            isPhone={false} open={columnsOpen} onOpenChange={setColumnsOpen} />
        </div>
      )}
      <StatTable columns={columns} rows={rows} pool={allRows} rowKey={r => r.tag} sort={sort} dir={dir} onSort={onSort}
        linkFor={r => linkFor(r.tag)} isPhone={isPhone} roomy={columnKeys.length > TEAM_DEFAULT_COLUMNS.length} />
      {/* Standings stay the website's (the redesign plan): linked, not duplicated. */}
      <p className="mt-2.5 mb-0 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>Each team's figures are its top 5 characters' by score, per match.</span>
        <a href={`${APPS.find(a => a.key === 'home').href}season`} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-orange-400 no-underline hover:underline">
          League standings <ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </div>
  );
}
