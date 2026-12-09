import React, { useState, useMemo, useEffect, useRef } from 'react';
import deltaJson from './delta_objects_tree.json';
import { renderMilSymPreviewToSvg } from '../lib/scid-delta-symbols-min.js';
import { getSidcMatchKey } from '../lib/sidc';

/* ---------- types ---------- */
/** Node as stored in delta_objects_tree.json */
export interface RawNode {
  name_en: string;
  name_ua: string;
  sidc?: string;
  delta_geometry?: string;
  geojson_geometry?: string;
  children?: RawNode[];
}

/** Node after indexing (adds navigation / search helpers) */
export interface TreeNode extends Omit<RawNode, 'children'> {
  children?: TreeNode[];
  _parent: TreeNode | null;
  _depth: number;
  _pe: string[]; // path, English
  _pu: string[]; // path, Ukrainian
  _hay: string; // lower-cased searchable text
}

export interface DeltaNavigatorProps {
  /** Receives a SIDC, returns the icon to render next to the element */
  renderSidcIcon?: (sidc: string) => React.ReactNode;
  /** Called when a node with a SIDC is selected */
  onSelect?: (node: TreeNode) => void;
  /** Whether to auto-focus the search input when visible (default true) */
  autoFocus?: boolean;
  /** Optional wrapper className */
  className?: string;
  /** Optional set of canonical SIDC match keys to restrict visible elements */
  allowedSidcKeys?: Set<string>;
}

const low = (s?: string): string => (s || '').toLowerCase();
const LIMIT = 300;

// Ukrainian alphabetical order (є, і, ї, ґ handled correctly); numbers compare as numbers
const collator = new Intl.Collator('uk', { sensitivity: 'base', numeric: true });
const byUa = (a: RawNode, b: RawNode): number =>
  collator.compare(a.name_ua || a.name_en, b.name_ua || b.name_en);

/* ---------- icons ---------- */
const Icon = ({ d, className = 'w-5 h-5' }: { d: string[]; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {d.map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const UP = ['M14 9 9 4 4 9', 'M20 20h-7a4 4 0 0 1-4-4V4'];
const CHEVRON = ['m9 18 6-6-6-6'];
const FOLDER = ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'];

// Pass a SIDC, get an SVG. Replace with your own function through the `renderSidcIcon` prop.
export function sidcPlaceholder(sidc: string): React.ReactNode {
  console.log('sidc---->', sidc);
  try {
    const options = {
      width: 24,
      height: 24,
      padding: 0,
      sidc,
      coordinates: [[10, 10]],
    };

    const padding = 10;
    const iconContent: string = renderMilSymPreviewToSvg(options, padding);

    return <div dangerouslySetInnerHTML={{ __html: iconContent }} />;
  } catch (e) {
    console.log('error ---->', e);
    return null;
  }
}

/* ---------- data ---------- */
function buildIndex(data: RawNode[]): {
  root: TreeNode;
  all: TreeNode[];
  bySidc: Map<string, TreeNode>;
} {
  const root: TreeNode = {
    name_ua: 'Усі об’єкти',
    name_en: 'All objects',
    children: structuredClone(data) as TreeNode[],
    _parent: null,
    _depth: 0,
    _pe: [],
    _pu: [],
    _hay: '',
  };
  const all: TreeNode[] = [];
  const bySidc = new Map<string, TreeNode>();
  (function walk(list: TreeNode[], parent: TreeNode, depth: number) {
    list.sort(byUa); // sort every level of the tree
    for (const n of list) {
      n._parent = parent;
      n._depth = depth;
      n._pe = [...parent._pe, n.name_en];
      n._pu = [...parent._pu, n.name_ua];
      n._hay = low(n.name_ua) + '\n' + low(n.name_en);
      all.push(n);
      if (n.sidc && !bySidc.has(n.sidc)) {
        bySidc.set(n.sidc, n);
      }
      if (n.children) walk(n.children, n, depth + 1);
    }
  })(root.children as TreeNode[], root, 1);
  return { root, all, bySidc };
}

function Hl({ text, re }: { text?: string; re: RegExp | null }) {
  if (!re || !text) return <>{text}</>;
  return (
    <>
      {text.split(re).map((p, i) =>
        i % 2 ? <mark key={i} className="bg-white/20 text-white rounded px-0.5">{p}</mark> : p
      )}
    </>
  );
}

const { root, all, bySidc } = buildIndex(deltaJson as RawNode[]);

export function findNodeBySidc(sidc: string): TreeNode | undefined {
  return bySidc.get(sidc);
}

/* ---------- component ---------- */
export default function DeltaNavigator({
  renderSidcIcon = sidcPlaceholder,
  onSelect,
  autoFocus = true,
  className,
  allowedSidcKeys,
}: DeltaNavigatorProps) {
  const [cur, setCur] = useState<TreeNode>(root);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [kbd, setKbd] = useState(true); // outline only while navigating with the keyboard
  const pending = useRef<TreeNode | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });

  // focus the search input as soon as the component becomes visible
  useEffect(() => {
    if (!autoFocus) return;
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) focusInput();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [autoFocus]);

  const tokens = useMemo(() => low(q).split(/\s+/).filter(Boolean), [q]);
  const re = useMemo(
    () =>
      tokens.length
        ? new RegExp('(' + tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi')
        : null,
    [tokens]
  );

  useEffect(() => {
    if (allowedSidcKeys && cur !== root) {
      setCur(root);
    }
  }, [allowedSidcKeys, cur]);

  const items = useMemo<TreeNode[]>(() => {
    if (allowedSidcKeys) {
      const matching = all.filter(
        (n) => n.sidc && allowedSidcKeys.has(getSidcMatchKey(n.sidc)),
      );
      if (!tokens.length) {
        return [...matching].sort(byUa);
      }
      const first = tokens[0];
      const rank = (n: TreeNode) =>
        low(n.name_ua).startsWith(first) || low(n.name_en).startsWith(first)
          ? 0
          : 1;
      return matching
        .filter((n) => tokens.every((t) => n._hay.includes(t)))
        .map((n, i): [TreeNode, number] => [n, i])
        .sort(
          (a, b) =>
            rank(a[0]) - rank(b[0]) ||
            a[0]._depth - b[0]._depth ||
            a[1] - b[1],
        )
        .map((x) => x[0]);
    }

    if (!tokens.length) {
      return cur.children || [];
    }
    const first = tokens[0];
    const rank = (n: TreeNode) =>
      low(n.name_ua).startsWith(first) || low(n.name_en).startsWith(first)
        ? 0
        : 1;
    return all
      .filter((n) => tokens.every((t) => n._hay.includes(t)))
      .map((n, i): [TreeNode, number] => [n, i])
      .sort(
        (a, b) =>
          rank(a[0]) - rank(b[0]) || a[0]._depth - b[0]._depth || a[1] - b[1],
      )
      .map((x) => x[0]);
  }, [tokens, cur, allowedSidcKeys]);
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
    const list = listRef.current;
    if (!list) return;
    if (sel < 0) {
      list.scrollTop = 0;
      return;
    }
    list.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel, items]);

  const go = (node: TreeNode) => {
    setCur(node);
    setQ('');
  };
  const up = () => {
    if (!cur._parent) return;
    pending.current = cur;
    go(cur._parent);
  };
  const open = (n: TreeNode) => {
    if (n.sidc) {
      if (onSelect) onSelect(n);
      else alert(n.sidc);
    } else if (n.children && n.children.length) go(n);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setKbd(true);
    const n: TreeNode | undefined = shown[sel];
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => (s > 0 ? s - 1 : cur._parent ? -1 : 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (sel === -1) up(); else if (n) open(n); }
    else if (e.key === 'Escape') { e.preventDefault(); if (q) setQ(''); else up(); }
    else if (e.key === 'Backspace' && !q) { e.preventDefault(); up(); }
    else if (e.key === 'ArrowLeft' && !q) { e.preventDefault(); up(); }
    else if (e.key === 'ArrowRight' && !allowedSidcKeys && e.currentTarget.selectionStart === q.length && n && n.children) { e.preventDefault(); go(n); }
  };

  const crumbs: TreeNode[] = [];
  for (let c: TreeNode | null = cur; c; c = c._parent) crumbs.unshift(c);

  return (
    <div
      ref={rootRef}
      className={
        className ??
        'h-full max-w-3xl mx-auto p-3 sm:p-6 flex flex-col gap-3 text-[#d0d3da]'
      }
    >
      <input
        ref={inputRef}
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Пошук / Search… (Винищувач, Fighter)"
        className="w-full rounded-sm bg-[#434753] text-[#e1e4ea] placeholder-[#9a9fab] px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[#4a7bd9]"
      />

      <div className="flex-1 min-h-0 flex flex-col rounded-sm border border-[#3b4252] bg-[#2d3341] overflow-hidden">
        <div className="flex items-center gap-3 px-3 py-2.5 border-b border-[#3b4252] bg-[#323949]">
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={up}
            disabled={!cur._parent}
            title="Go up (Backspace / Esc)"
            className={'cursor-pointer shrink-0 p-2 rounded-lg text-[#d0d3da] hover:bg-[#4674dc] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent ' + (sel === -1 ? 'ring-1 ring-[#4a7bd9] bg-[#3d4559]' : '')}
          >
            <Icon d={UP} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-[#e1e4ea] truncate">{cur.name_ua}</div>
            <div className="text-sm text-[#8b91a0] truncate">{cur.name_en}</div>
          </div>
          <div className="shrink-0 text-xs text-[#8b91a0]">
            {tokens.length ? items.length + ' found' : items.length + ' items'}
          </div>
        </div>

        {cur !== root && !tokens.length && (
          <div className="flex flex-wrap items-center gap-1 px-4 py-1.5 text-xs text-[#8b91a0] border-b border-[#3b4252]">
            {crumbs.map((c, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span>›</span>}
                <button onMouseDown={(e) => e.preventDefault()} onClick={() => go(c)} className="hover:text-[#7e99e6] hover:underline">
                  {c === root ? 'Усі' : c.name_ua}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}

        <div ref={listRef} className="flex-1 overflow-y-auto">
          {shown.length === 0 && <div className="p-8 text-center text-[#8b91a0]">Nothing found</div>}
          {shown.map((n, i) => {
            const kids = n.children ? n.children.length : 0;
            const folderOnly = kids > 0 && !n.sidc; // not selectable, only opens: whole row highlights as one
            return (
              <div
                key={n._pe.join('>')}
                data-i={i}
                onMouseMove={() => { setKbd(false); if (sel !== i) setSel(i); }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => open(n)}
                className={'flex items-stretch h-16 cursor-pointer border-b border-[#3b4252] ' + (folderOnly ? 'group hover:bg-[#4674dc] ' : '') + (kbd && i === sel ? 'ring-1 ring-inset ring-[#4a7bd9]' : '')}
              >
                <div className={'group flex-1 min-w-0 flex items-center gap-3 pl-4 pr-3 ' + (folderOnly ? '' : 'hover:bg-[#4674dc]')}>
                  <div className={`shrink-0 w-7 h-7 ${n.sidc ? '[&_svg]:w-full [&_svg]:h-full' : ''} flex items-center justify-center ${kids && !n.sidc ? 'text-[#d0d3da]' : 'text-[#c9ccd4]'}`}>
                    {n.sidc ? renderSidcIcon(n.sidc) : <Icon d={FOLDER} className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    {(tokens.length > 0 || Boolean(allowedSidcKeys)) && n._parent !== root && (
                      <div className="text-[11px] text-[#7a8090] group-hover:text-[#dbe4fb] truncate">{n._pu.slice(0, -1).join(' › ')}</div>
                    )}
                    <div className="text-[#d0d3da] group-hover:text-white truncate"><Hl text={n.name_ua} re={re} /></div>
                    <div className="text-sm text-[#8b91a0] group-hover:text-[#dbe4fb] truncate"><Hl text={n.name_en} re={re} /></div>
                  </div>
                  {n.geojson_geometry && (
                    <span title={n.delta_geometry} className="hidden sm:inline shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-[#3b4252] text-[#aab0bd]">{n.geojson_geometry}</span>
                  )}
                </div>
                {kids > 0 && !allowedSidcKeys && (
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => { e.stopPropagation(); go(n); }}
                    title="Open (→)"
                    className="cursor-pointer relative shrink-0 w-16 self-stretch flex items-center justify-center text-[#d0d3da] hover:bg-[#4674dc] hover:text-white group-hover:text-white before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:h-8 before:w-px before:bg-[#545a68] hover:before:opacity-0 group-hover:before:opacity-0"
                  >
                    <span className="shrink-0 text-xs">{kids}</span>
                    <Icon d={CHEVRON} className="w-5 h-5" />
                  </button>
                )}
              </div>
            );
          })}
          {items.length > LIMIT && <div className="p-3 text-center text-xs text-[#8b91a0]">Showing first {LIMIT} of {items.length} — refine your search</div>}
        </div>
      </div>
    </div>
  );
}