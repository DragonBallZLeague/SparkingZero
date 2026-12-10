import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Segmented from '../../shell/Segmented.jsx';
import ColumnsMenu from '../../shell/ColumnsMenu.jsx';
import { useQueryUpdate } from '../../shell/useQueryUpdate.js';
import { useIsPhone, useTableSize } from '../../shell/useMediaQuery.js';
import { FULL_FROM } from './PooledTab.jsx';
import {
  CHAR_COLUMNS, COLUMN_PRESETS, DEFAULT_COLUMNS, DEFAULT_PHONE_STATS, columnByKey, readColumns, writeColumns,
} from '../characters/characterRows.js';

/**
 * The Stats view of Meta's AI strategies and Capsules tabs (2026-12-09, the
 * league's ask): beside each tab's own columns (the AI strategies' style
 * shifts, the capsules' build type shares), the Characters page's Stats
 * columns over the pooled rows, with the same Columns menu and the same
 * `cols` in the link. `view=stats` in the URL; the tab's own view is the
 * default. Switching view drops the sort, as the Characters page does.
 *
 * Returns { stats, columns, phone, switcher, menu }: whether the Stats view
 * is on, its columns, PooledTab's `phone` setting for it, and the two
 * controls for the tab's control row.
 */
export function useMetaStatsView(ownLabel) {
  const [params] = useSearchParams();
  const update = useQueryUpdate();
  const isPhone = useIsPhone();
  // A compact table shows the picked columns instead, as on the Characters page.
  const full = useTableSize(FULL_FROM) === 'full';
  const [open, setOpen] = useState(false);
  const stats = params.get('view') === 'stats';
  const keys = readColumns(params);
  const columns = keys.map(columnByKey).filter(Boolean);

  const setView = v => update(p => {
    if (v === 'stats') p.set('view', 'stats'); else p.delete('view');
    p.delete('sort'); p.delete('dir');
  });
  const setColumns = next => update(p => {
    writeColumns(p, next);
    const s = p.get('sort');
    if (s && !['name', 'score', 'matches'].includes(s) && !next.includes(s)) { p.delete('sort'); p.delete('dir'); }
  });

  return {
    stats,
    columns,
    // more columns than the standard set: wider figure columns (StatTable's `roomy`)
    roomy: stats && keys.length > DEFAULT_COLUMNS.length,
    phone: { key: 'szl.analyzer.characters.phoneCols', defaults: DEFAULT_PHONE_STATS, byKey: columnByKey },
    switcher: (
      <Segmented label="View" value={stats ? 'stats' : 'own'} onChange={v => setView(v === 'stats' ? 'stats' : 'own')}
        options={[{ value: 'own', label: ownLabel }, { value: 'stats', label: 'Stats' }]} />
    ),
    menu: stats && full ? (
      <ColumnsMenu columns={CHAR_COLUMNS} selected={keys} presets={COLUMN_PRESETS} onChange={setColumns}
        isPhone={isPhone} open={open} onOpenChange={setOpen} />
    ) : null,
  };
}
