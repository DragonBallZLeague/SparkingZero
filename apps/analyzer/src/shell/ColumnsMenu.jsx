import React from 'react';
import {
  useFloating, autoUpdate, offset, flip, shift, size,
  useClick, useDismiss, useRole, useInteractions, FloatingPortal,
} from '@floating-ui/react';
import { ChevronDown, Check, Columns3 } from 'lucide-react';
import { Sheet } from './ChipMenu.jsx';

/**
 * The Columns control (2026-12-09, the plan's "Filtering and columns"): which
 * of a table's columns show, kept in the link (`cols`) by the page, so a
 * shared link shows the same columns. Presets first (the default set, each
 * group alone, everything), then every column by group, to tick.
 *
 * `columns` [{ key, label, group, title? }], `selected` keys, `presets`
 * [{ label, keys }], `onChange(keys)`. At least one column stays ticked. A
 * table too wide for the screen scrolls sideways (shell/StatTable.jsx).
 */
export default function ColumnsMenu({ columns, selected, presets = [], onChange, isPhone, open, onOpenChange }) {
  const { refs, floatingStyles, context } = useFloating({
    open: open && !isPhone,
    onOpenChange,
    placement: 'bottom-end',
    middleware: [
      offset(6), flip(), shift({ padding: 8 }),
      size({ apply({ availableHeight, elements }) {
        elements.floating.style.maxHeight = `${Math.max(220, Math.min(availableHeight - 8, window.innerHeight * 0.75))}px`;
      } }),
    ],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context, { enabled: !isPhone }),
    useDismiss(context, { enabled: !isPhone }),
    useRole(context, { role: 'dialog' }),
  ]);

  const body = <ColumnsList columns={columns} selected={selected} presets={presets} onChange={onChange} big={isPhone} />;
  return (
    <>
      <button ref={refs.setReference} type="button" data-chip="columns" aria-expanded={open}
        {...getReferenceProps({ onClick: isPhone ? () => onOpenChange(!open) : undefined })}
        className="h-[30px] sm:h-8 pl-2.5 pr-2 sm:pl-[11px] sm:pr-[9px] inline-flex flex-none items-center gap-1.5 rounded-[8px] border border-solid border-gray-700 bg-gray-800 text-[12.5px] sm:text-[13px] font-medium text-slate-200 whitespace-nowrap cursor-pointer hover:border-slate-400/[.35]">
        <Columns3 className="w-3.5 h-3.5 text-slate-400" />Columns<span className="text-slate-500 tabular-nums">({selected.length})</span>
        <ChevronDown className="w-2.5 h-2.5 opacity-70" strokeWidth={3} aria-hidden="true" />
      </button>
      {open && !isPhone && (
        <FloatingPortal>
          <div ref={refs.setFloating} style={floatingStyles} {...getFloatingProps()}
            className="z-[60] w-[320px] overflow-auto rounded-[10px] border border-solid border-gray-700 bg-shell-pop p-2 shadow-[0_16px_36px_-10px_rgba(0,0,0,.7)]">
            {body}
          </div>
        </FloatingPortal>
      )}
      {open && isPhone && <Sheet title="Columns" onClose={() => onOpenChange(false)}>{body}</Sheet>}
    </>
  );
}

function ColumnsList({ columns, selected, presets, onChange, big }) {
  const groups = [...new Set(columns.map(c => c.group))];
  const same = (a, b) => a.length === b.length && a.every(k => b.includes(k));
  const toggle = key => {
    if (selected.includes(key)) { if (selected.length > 1) onChange(selected.filter(k => k !== key)); }
    else onChange([...selected, key]);
  };
  const head = 'px-2 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[.06em] text-slate-500';
  return (
    <div>
      {presets.length > 0 && (
        <>
          <div className={head}>Presets</div>
          <div className="flex flex-wrap gap-1.5 px-1.5 pb-1.5">
            {presets.map(p => {
              const on = same(p.keys, selected);
              return (
                <button key={p.label} type="button" onClick={() => onChange(p.keys)}
                  className={`h-7 px-2.5 rounded-[7px] border border-solid text-[12.5px] font-medium cursor-pointer ${
                    on ? 'bg-brand/[.12] border-brand/[.55] text-white' : 'bg-transparent border-gray-700 text-slate-300 hover:border-slate-400/[.35]'}`}>
                  {p.label}
                </button>
              );
            })}
          </div>
        </>
      )}
      {groups.map(g => (
        <div key={g}>
          <div className={head}>{g}</div>
          {columns.filter(c => c.group === g).map(c => {
            const on = selected.includes(c.key);
            return (
              <button key={c.key} type="button" role="menuitemcheckbox" aria-checked={on} onClick={() => toggle(c.key)} title={c.title}
                className={`w-full flex items-center gap-2 px-2.5 rounded-md border-0 bg-transparent text-left cursor-pointer hover:bg-slate-400/10 text-slate-200 ${
                  big ? 'min-h-[44px] text-[15px]' : 'min-h-[32px] py-[5px] text-[13.5px]'}`}>
                <span className={`w-[15px] h-[15px] flex-none rounded inline-flex items-center justify-center border-[1.5px] border-solid ${
                  on ? 'bg-brand border-brand text-gray-900' : 'border-slate-500'}`}>
                  {on && <Check className="w-3 h-3" strokeWidth={3.5} />}
                </span>
                {c.label}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
