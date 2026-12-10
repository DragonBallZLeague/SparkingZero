import React, { useEffect, useState } from 'react';
import { FloatingPortal } from '@floating-ui/react';
import { Download, SlidersHorizontal, ChevronRight, ChevronLeft, X } from 'lucide-react';
import ChipMenu, { OptionList, multiLabel } from './ChipMenu.jsx';
import { SCOPE_DIMS, dimValues, valueCounts, formatValue } from './scopeModel.js';
import { useIsPhone } from './useMediaQuery.js';

/** The navbar's height: 4px accent + 56px bar + 1px rule (packages/ui NavBar.css). */
export const NAV_H = 61;
/** This bar's height. Sticky table headers sit at NAV_H + SCOPE_H. */
export const SCOPE_H = 52;

/** The panel's groups, in order. A page's own filters go under `page`. */
export const FILTER_GROUPS = [
  ['matches', 'Which matches'],
  ['teams', 'Teams'],
  ['performances', 'Which performances'],
  ['page', 'This page'],
];

/**
 * The sticky filter bar every page shares, layout B of the filter concepts
 * (chosen 2026-12-09; the plan's "Filtering and columns"). It replaced the
 * one-line chip bar.
 *
 * - "Filters (n)" opens the filter panel: every filter, in the groups above,
 *   each opening its option list in place. A side panel on a desktop, the whole
 *   screen on a phone.
 * - The bar then shows only what is set, each a pill that opens its list or is
 *   removed with its ×, so what narrows the data is always visible.
 * - "Clear all" removes every filter, the match scope included (every match
 *   ever played), not back to the default.
 * - A filter the page does not use (`applies: false`) stays set for the pages
 *   that do, but is greyed out here (a grey dashed pill, a grey row in the
 *   panel, "Not used on this page") rather than silently doing nothing, and
 *   is not counted in "Filters (n)".
 * - The match count and the full Excel workbook, right-aligned.
 *
 * `filters` are ChipMenu chips plus `group` and `applies`. In the Sandbox the
 * filters are the same without the match scope (its matches are the uploads),
 * with `emptyText` saying so; before any upload, `uploads` replaces them with
 * a note.
 */
export default function ScopeBar({ filters = [], onClearAll = null, matchCount = null, onExcel = null, uploads = null, emptyText = 'No filters: every match ever played' }) {
  const isPhone = useIsPhone();
  const [openId, setOpenId] = useState(null);
  const [panel, setPanel] = useState(false);
  const set = filters.filter(c => c.set);
  // What narrows this page: the set filters it uses.
  const used = set.filter(c => c.applies !== false);
  const countText = matchCount !== null ? `${matchCount.toLocaleString('en-US')} match${matchCount === 1 ? '' : 'es'}` : null;

  return (
    <div className="sticky z-40 border-0 border-b border-solid border-gray-700 bg-gray-900/[.96] backdrop-blur" style={{ top: NAV_H }}>
      <div className="px-4 sm:px-6"><div className="max-w-page mx-auto flex items-center gap-2.5" style={{ height: SCOPE_H }}>
        {uploads ? (
          <span className="flex-1 min-w-0 truncate text-[13px] text-slate-300">{uploads}</span>
        ) : (
          <div className="flex flex-1 min-w-0 items-center gap-1.5 overflow-x-auto pr-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ WebkitMaskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)', maskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)' }}>
            <button type="button" data-shell="filters" onClick={() => setPanel(true)}
              className={`h-[30px] sm:h-8 px-[11px] inline-flex flex-none items-center gap-1.5 rounded-[8px] border border-solid text-[13px] font-medium cursor-pointer ${
                used.length ? 'bg-brand/[.12] border-brand/[.55] text-white' : 'bg-gray-800 border-gray-700 text-slate-200 hover:border-slate-400/[.35]'}`}>
              <SlidersHorizontal className="w-3.5 h-3.5" />Filters{used.length ? ` (${used.length})` : ''}
            </button>
            {set.length > 0 && <span className="mx-0.5 h-5 w-px flex-none bg-gray-700" aria-hidden="true" />}
            {!set.length && <span className="ml-1 flex-none text-[13px] text-slate-500">{emptyText}</span>}
            {set.map(c => (
              <Pill key={c.id} chip={c} isPhone={isPhone} open={openId === c.id} onOpenChange={o => setOpenId(o ? c.id : null)} />
            ))}
            {set.length > 0 && onClearAll && (
              <button type="button" data-shell="clear-all" onClick={() => { setOpenId(null); onClearAll(); }}
                className="h-8 flex-none px-2 rounded-[8px] border border-solid border-transparent bg-transparent text-[13px] font-medium text-orange-300 cursor-pointer hover:border-brand/[.55]">
                Clear all
              </button>
            )}
          </div>
        )}
        <div className="flex flex-none items-center gap-2.5 text-[13px]">
          {countText && <span className="hidden sm:inline text-slate-400 tabular-nums">{countText}</span>}
          {onExcel && (
            <button type="button" onClick={onExcel} title="Download all data for this scope (.xlsx)"
              className="hidden sm:inline-flex h-8 px-[11px] items-center gap-1.5 rounded-[8px] border border-solid border-gray-700 bg-transparent text-slate-200 text-[13px] font-medium cursor-pointer hover:border-slate-400/[.35]">
              <Download className="w-3.5 h-3.5" />Excel
            </button>
          )}
        </div>
      </div></div>

      {panel && !uploads && (
        <FilterPanel filters={filters} isPhone={isPhone} countText={countText} onClose={() => setPanel(false)}
          onClearAll={set.length && onClearAll ? onClearAll : null} onExcel={onExcel} />
      )}
    </div>
  );
}

/** What a pill says: "Season: Season 0", or the label alone when it already names itself. */
function pillText(c) {
  if (c.pill) return c.pill;
  const label = String(c.label || '');
  return label.toLowerCase().startsWith(String(c.name).toLowerCase()) ? label : `${c.name}: ${label}`;
}

/** A set filter in the bar: opens its option list; × removes it. */
function Pill({ chip, isPhone, open, onOpenChange }) {
  const off = chip.applies === false;
  const remove = () => {
    if (chip.onRemove) chip.onRemove();
    else chip.onChange(chip.multi ? [] : '');
  };
  return (
    <span className="inline-flex flex-none items-center" title={off ? `${chip.name} is not used on this page` : undefined}>
      <ChipMenu chip={{ ...chip, label: pillText(chip), off }} isPhone={isPhone} open={open} onOpenChange={onOpenChange}
        className="!rounded-r-none !border-r-0" caret={false} />
      <button type="button" onClick={remove} aria-label={`Remove ${chip.name}`}
        className={`h-[30px] sm:h-8 w-7 flex-none inline-flex items-center justify-center rounded-r-[8px] border cursor-pointer ${off
          ? 'border-dashed border-gray-600 border-l-gray-700 bg-transparent text-slate-500 hover:text-slate-300'
          : 'border-solid border-brand/[.55] border-l-brand/[.25] bg-brand/[.12] text-orange-300 hover:bg-brand/[.22]'}`}>
        <X className="w-3.5 h-3.5" strokeWidth={2.5} />
      </button>
    </span>
  );
}

/**
 * Every filter, grouped. A row opens its option list in the panel; the panel's
 * header goes back. Picks apply at once (the bar and the page update behind
 * the panel); "Show" closes it.
 */
function FilterPanel({ filters, isPhone, countText, onClose, onClearAll, onExcel }) {
  const [drill, setDrill] = useState(null);
  const chip = drill ? filters.find(c => c.id === drill) : null;
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') (drill ? setDrill(null) : onClose()); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drill, onClose]);

  const head = 'flex items-center gap-2 px-4 sm:px-5 h-[60px] flex-none border-0 border-b border-solid border-gray-700';
  const iconBtn = 'h-9 w-9 flex-none inline-flex items-center justify-center rounded-[8px] border border-solid border-gray-700 bg-transparent text-slate-200 cursor-pointer hover:border-slate-400/[.35]';
  const groups = FILTER_GROUPS.map(([g, title]) => [title, filters.filter(c => (c.group || 'page') === g)]).filter(([, cs]) => cs.length);

  return (
    <FloatingPortal>
      <div className="fixed inset-0 z-[69] bg-black/45" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-label="Filters" data-shell="filter-panel"
        className={`fixed top-0 bottom-0 right-0 z-[70] flex flex-col bg-shell-panel border-0 border-l border-solid border-gray-700 shadow-[0_0_40px_rgba(0,0,0,.5)] ${isPhone ? 'left-0' : 'w-[400px]'}`}>
        {chip ? (
          <>
            <div className={head}>
              <button type="button" className={iconBtn} onClick={() => setDrill(null)} aria-label="Back to all filters"><ChevronLeft className="w-4 h-4" /></button>
              <span className="flex-1 min-w-0 truncate text-[16px] font-bold text-white">{chip.name}</span>
              {chip.set && (
                <button type="button" onClick={() => (chip.onRemove ? chip.onRemove() : chip.onChange(chip.multi ? [] : ''))}
                  className="h-8 px-2 rounded-[8px] border border-solid border-transparent bg-transparent text-[13px] font-medium text-orange-300 cursor-pointer hover:border-brand/[.55]">Clear</button>
              )}
            </div>
            <div className="flex-1 overflow-auto px-3 sm:px-4 py-3">
              {chip.applies === false && <p className="mx-2.5 mb-2 mt-0 text-[13px] text-slate-400">Not used on this page; kept for the pages that use it.</p>}
              <OptionList key={chip.id} chip={chip.multi ? chip : { ...chip, onChange: v => { chip.onChange(v); setDrill(null); } }} big={isPhone} autoFocusSearch={!isPhone} />
            </div>
          </>
        ) : (
          <>
            <div className={head}>
              <span className="flex-1 text-[16px] font-bold text-white">Filters</span>
              {onClearAll && (
                <button type="button" onClick={onClearAll}
                  className="h-8 px-2 rounded-[8px] border border-solid border-transparent bg-transparent text-[13px] font-medium text-orange-300 cursor-pointer hover:border-brand/[.55]">Clear all</button>
              )}
              <button type="button" className={iconBtn} onClick={onClose} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-auto px-4 sm:px-5 pb-6">
              {groups.map(([title, cs]) => (
                <section key={title}>
                  <h3 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[.06em] text-slate-500">{title}</h3>
                  {cs.map(c => (
                    <button key={c.id} type="button" data-filter={c.id} onClick={() => setDrill(c.id)}
                      className="w-full flex items-center gap-3 min-h-[46px] py-1.5 px-0.5 border-0 border-b border-solid border-gray-700/50 bg-transparent text-left cursor-pointer hover:bg-slate-400/[.05]">
                      <span className="min-w-0">
                        <span className={`block text-[14.5px] ${c.applies === false ? 'text-slate-500' : 'text-slate-100'}`}>{c.name}</span>
                        {c.applies === false && <span className="block text-[12px] text-slate-500">Not used on this page</span>}
                      </span>
                      <span className={`ml-auto min-w-0 max-w-[60%] truncate text-[13.5px] ${c.applies === false ? 'text-slate-500' : c.set ? 'text-orange-400' : 'text-slate-400'}`}>
                        {c.set ? c.label : (c.multi ? c.allLabel : (c.options.find(o => String(o.v) === String(c.selected)) || {}).l)}
                      </span>
                      <ChevronRight className="w-4 h-4 flex-none text-slate-500" />
                    </button>
                  ))}
                </section>
              ))}
            </div>
          </>
        )}
        <div className="flex flex-none gap-2.5 px-4 sm:px-5 py-3.5 border-0 border-t border-solid border-gray-700">
          {isPhone && onExcel && (
            <button type="button" onClick={() => { onClose(); onExcel(); }} aria-label="Download all data (.xlsx)"
              className="h-11 w-11 flex-none inline-flex items-center justify-center rounded-[8px] border border-solid border-gray-700 bg-transparent text-slate-200 cursor-pointer">
              <Download className="w-4 h-4" />
            </button>
          )}
          <button type="button" onClick={onClose} data-shell="filter-done"
            className="flex-1 h-11 rounded-[8px] border-0 bg-brand text-gray-900 text-[15px] font-bold cursor-pointer">
            {countText ? `Show ${countText}` : 'Done'}
          </button>
        </div>
      </div>
    </FloatingPortal>
  );
}

/**
 * The match scope's filters as chips (the panel's "Which matches"): Season,
 * Match type, Difficulty, Season phase, Match size, from the tag index.
 */
export function scopeChips(scopeState) {
  const { tagsIndex, scope: current, setDim } = scopeState;
  if (!tagsIndex) return [];
  return SCOPE_DIMS.map(d => {
    const selected = current[d.key] || [];
    const counts = valueCounts(tagsIndex, current, d.key);
    return {
      id: d.key,
      name: d.name,
      group: 'matches',
      multi: true,
      selected,
      set: selected.length > 0,
      label: multiLabel(d.name, selected, v => formatValue(d.key, v)),
      allLabel: d.all,
      options: dimValues(tagsIndex, d.key).map(v => ({
        v, l: formatValue(d.key, v), cnt: (counts.get(v) || 0).toLocaleString('en-US'), dis: !counts.get(v),
      })),
      onChange: next => setDim(d.key, next),
    };
  });
}
