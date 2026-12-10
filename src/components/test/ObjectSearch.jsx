import { useEffect, useId, useMemo, useRef, useState } from "react";
import { searchObjects, OBJECTS } from "./objects";
import { Icon } from "./IconSelect.jsx";

/**
 * Вибір головного значка (поз. 11–16 SIDC).
 * value — поточний об'єкт або null; symbolSet — код набору символів:
 * обраний набір звужує список, "00" — пошук по всіх наборах.
 * onReset — скинути значок до 000000 (кнопка показується, лише якщо передано).
 */
export default function ObjectSearch({ value, onChange, symbolSet = "00", onReset, renderPreview }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const listId = useId();

  useEffect(() => setActive(0), [symbolSet]);

  const { items, total } = useMemo(() => searchObjects(query, { symbolSet }), [query, symbolSet]);

  const pick = (obj) => {
    onChange(obj);
    setQuery("");
    setOpen(false);
  };

  const scrollTo = (i) =>
    listRef.current?.children[i]?.scrollIntoView({ block: "nearest" });

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      const i = Math.min(active + 1, items.length - 1);
      setActive(i);
      scrollTo(i);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const i = Math.max(active - 1, 0);
      setActive(i);
      scrollTo(i);
    } else if (e.key === "Enter" && open && items[active]) {
      e.preventDefault();
      pick(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const browsing = symbolSet !== "00";
  const showList = open && (query.trim() !== "" || browsing);

  return (
    <div>
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-label="Головний значок"
          placeholder={
            browsing
              ? "Пошук у вибраному наборі: назва, англ. назва або SIDC"
              : `Пошук серед ${OBJECTS.length} об’єктів: назва, англ. назва або SIDC`
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm placeholder:text-stone-400 focus:border-moss-600 focus:outline-none focus:ring-2 focus:ring-moss-600/25"
        />

        {showList && (
          <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border border-stone-300 bg-white shadow-lg">
            {items.length === 0 ? (
              <p className="px-3 py-3 text-sm text-stone-500">Нічого не знайдено</p>
            ) : (
              <>
                <ul id={listId} role="listbox" ref={listRef} className="max-h-72 overflow-y-auto">
                  {items.map((o, i) => (
                    <li
                      key={o.sidc + i}
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pick(o);
                      }}
                      onMouseEnter={() => setActive(i)}
                      className={`flex cursor-pointer items-center gap-2 px-3 py-2 ${i === active ? "bg-moss-100" : ""}`}
                    >
                      {renderPreview && <Icon svg={renderPreview(o)} size={44} />}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-sm font-medium text-stone-900">{o.nameUa}</span>
                          <span className="shrink-0 font-mono text-xs text-stone-400">{o.sidc}</span>
                        </div>
                        {o.path.length > 0 && (
                          <div className="mt-0.5 truncate text-xs text-stone-500">
                            {o.path.join(" › ")}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                {total > items.length && (
                  <p className="border-t border-stone-200 px-3 py-1.5 text-xs text-stone-500">
                    Показано {items.length} із {total} — уточніть запит
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {value && (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-md border border-moss-600/30 bg-moss-50 px-3 py-2.5">
          {renderPreview && <Icon svg={renderPreview(value)} size={56} />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-stone-900">{value.nameUa}</p>
            <p className="text-xs text-stone-500">{value.nameEn}</p>
            {value.path.length > 0 && (
              <p className="mt-0.5 text-xs text-stone-500">{value.path.join(" › ")}</p>
            )}
            <p className="mt-1 font-mono text-xs text-moss-700">
              {value.sidc}
              {value.geometry ? <span className="ml-2 font-sans text-stone-500">· {value.geometry}</span> : null}
            </p>
          </div>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-stone-600 hover:bg-white focus-visible:outline-2 focus-visible:outline-moss-600"
            >
              Скинути
            </button>
          )}
        </div>
      )}
    </div>
  );
}