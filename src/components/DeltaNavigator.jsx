import React, { useState, useMemo, useEffect, useRef } from 'react';
import deltaJson from "./delta_objects_tree.json";
import { renderMilSymPreviewToSvg } from "../lib/scid-delta-symbols-min.js";

const low = (s) => (s || '').toLowerCase();
const LIMIT = 300;

/* ---------- icons ---------- */
const Icon = ({ d, className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {d.map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const UP = ['M14 9 9 4 4 9', 'M20 20h-4a4 4 0 0 1-4-4V4'];
const CHEVRON = ['m9 18 6-6-6-6'];
const FOLDER = ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'];

// Placeholder: pass a SIDC, get an SVG. Replace with the real symbol renderer
// (or pass your own function through the `renderSidcIcon` prop).
export function sidcPlaceholder(sidc) {
  console.log("sidc---->", sidc);
  try {
    const options = {
      width: 24,
      height: 24,
      padding: 0,
      sidc,
      coordinates: [
        [10, 10],
      ],
    };

    const padding = 10;
    const iconContent = renderMilSymPreviewToSvg(options, padding);


    return (<div dangerouslySetInnerHTML={{ __html: iconContent }} />);

  } catch (e) {

    console.log("error ---->", e);
  }
}

/* ---------- data ---------- */
function buildIndex(data) {
  const root = { name_ua: 'Усі об’єкти', name_en: 'All objects', children: structuredClone(data), _parent: null };
  const all = [];
  (function walk(list, parent, depth) {
    for (const n of list) {
      n._parent = parent;
      n._depth = depth;
      n._pe = parent._pe ? [...parent._pe, n.name_en] : [n.name_en];
      n._pu = parent._pu ? [...parent._pu, n.name_ua] : [n.name_ua];
      n._hay = low(n.name_ua) + '\n' + low(n.name_en);
      all.push(n);
      if (n.children) walk(n.children, n, depth + 1);
    }
  })(root.children, root, 1);
  return { root, all };
}

function Hl({ text, re }) {
  if (!re || !text) return text;
  return text.split(re).map((p, i) =>
    i % 2 ? <mark key={i} className="bg-yellow-200 dark:bg-yellow-500/40 text-inherit rounded px-0.5">{p}</mark> : p
  );
}

const { root, all } = buildIndex(deltaJson);

/* ---------- component ---------- */
export default function DeltaNavigator({ renderSidcIcon = sidcPlaceholder }) {
  const [cur, setCur] = useState(root);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [toast, setToast] = useState('');
  const pending = useRef(null);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const focusInput = () => inputRef.current && inputRef.current.focus({ preventScroll: true });

  // focus the search input as soon as the component becomes visible
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && focusInput());
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const tokens = useMemo(() => low(q).split(/\s+/).filter(Boolean), [q]);
  const re = useMemo(
    () => tokens.length ? new RegExp('(' + tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi') : null,
    [tokens]
  );

  const items = useMemo(() => {
    if (!tokens.length) return cur.children || [];
    const first = tokens[0];
    const rank = (n) => (low(n.name_ua).startsWith(first) || low(n.name_en).startsWith(first) ? 0 : 1);
    return all.filter((n) => tokens.every((t) => n._hay.includes(t)))
      .map((n, i) => [n, i])
      .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0]._depth - b[0]._depth || a[1] - b[1])
      .map((x) => x[0]);
  }, [tokens, cur, all]);
  const shown = items.slice(0, LIMIT);

  useEffect(() => {
    let i = 0;
    if (pending.current) {
      const k = shown.indexOf(pending.current);
      if (k >= 0) i = k;
      pending.current = null;
    }
    setSel(i);
  }, [items]);

  useEffect(() => {
    const el = listRef.current && listRef.current.querySelector('[data-i="' + sel + '"]');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [sel, items]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const go = (node) => { setCur(node); setQ(''); };
  const up = () => {
    if (!cur._parent) return;
    pending.current = cur;
    go(cur._parent);
  };
  const open = (n) => {
    if (n.children && n.children.length) go(n);
    else if (tokens.length) { pending.current = n; go(n._parent); }
    else {
      try { navigator.clipboard.writeText(n.sidc); } catch (e) { }
      setToast('SIDC ' + n.sidc);
    }
  };

  const onKeyDown = (e) => {
    const n = shown[sel];
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (n) open(n); }
    else if (e.key === 'Escape') { e.preventDefault(); q ? setQ('') : up(); }
    else if (e.key === 'Backspace' && !q) { e.preventDefault(); up(); }
    else if (e.key === 'ArrowLeft' && !q) { e.preventDefault(); up(); }
    else if (e.key === 'ArrowRight' && !q && n && n.children) { e.preventDefault(); go(n); }
  };

  const crumbs = [];
  for (let c = cur; c; c = c._parent) crumbs.unshift(c);

  return (
    <div ref={rootRef} className="h-full max-w-3xl mx-auto p-3 sm:p-6 flex flex-col gap-3">
      <input
        ref={inputRef}
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Пошук / Search… (Винищувач, Fighter)"
        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-4 py-3 text-base outline-none focus:ring-2 focus:ring-indigo-500"
      />

      <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center gap-3 px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60">
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={up}
            disabled={!cur._parent}
            title="Go up (Backspace / Esc)"
            className="shrink-0 p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <Icon d={UP} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{cur.name_ua}</div>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">{cur.name_en}</div>
          </div>
          <div className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
            {tokens.length ? items.length + ' found' : items.length + ' items'}
          </div>
        </div>

        {cur !== root && !tokens.length && (
          <div className="flex flex-wrap items-center gap-1 px-4 py-1.5 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
            {crumbs.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span>›</span>}
                <button onMouseDown={(e) => e.preventDefault()} onClick={() => go(c)} className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline">
                  {c === root ? 'Усі' : c.name_ua}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}

        <div ref={listRef} className="flex-1 overflow-y-auto">
          {shown.length === 0 && <div className="p-8 text-center text-slate-500 dark:text-slate-400">Nothing found</div>}
          {shown.map((n, i) => {
            const kids = n.children ? n.children.length : 0;
            return (
              <div
                key={n._pe.join('>')}
                data-i={i}
                onMouseMove={() => sel !== i && setSel(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => open(n)}
                className={'flex items-center gap-3 px-4 py-2 cursor-pointer border-b border-slate-100 dark:border-slate-800 ' + (i === sel ? 'bg-indigo-50 dark:bg-indigo-500/15' : '')}
              >
                <div className={'shrink-0 w-7 h-7 flex items-center justify-center [&_svg]:w-full [&_svg]:h-full ' + (kids ? 'text-amber-500' : 'text-slate-500 dark:text-slate-400')}>
                  {kids ? <Icon d={FOLDER} className="w-6 h-6" /> : n.sidc ? renderSidcIcon(n.sidc) : null}
                </div>
                <div className="min-w-0 flex-1">
                  {tokens.length > 0 && n._parent !== root && (
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{n._pu.slice(0, -1).join(' › ')}</div>
                  )}
                  <div className="text-slate-900 dark:text-slate-100 truncate"><Hl text={n.name_ua} re={re} /></div>
                  <div className="text-sm text-slate-500 dark:text-slate-400 truncate"><Hl text={n.name_en} re={re} /></div>
                </div>
                {n.geojson_geometry && (
                  <span title={n.delta_geometry} className="hidden sm:inline shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{n.geojson_geometry}</span>
                )}
                {kids > 0 && (
                  <div className="shrink-0 flex items-center gap-0.5 text-xs text-slate-400 dark:text-slate-500">
                    {kids}<Icon d={CHEVRON} className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}
          {items.length > LIMIT && <div className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">Showing first {LIMIT} of {items.length} — refine your search</div>}
        </div>
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1 justify-center">
        <span>↑ ↓ move</span><span>Enter open / copy SIDC</span><span>Backspace / Esc up</span><span>type to search</span>
      </div>
      {toast && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm shadow-lg">{toast}</div>}
    </div>
  );
}