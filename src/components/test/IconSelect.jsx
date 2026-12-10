import { useEffect, useId, useRef, useState } from "react";

/** Інлайн-SVG у квадратній рамці фіксованого розміру */
export function Icon({ svg, size = 40 }) {
    return (
        <span
            aria-hidden="true"
            style={{
                display: "inline-flex",
                width: size,
                height: size,
                flex: `0 0 ${size}px`,
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
            }}
            dangerouslySetInnerHTML={{ __html: svg || "" }}
        />
    );
}

/**
 * Випадаючий список з мініатюрою знака біля кожного пункту.
 * options: [{ value, label, preview?: () => svgString }]
 * preview викликається лише для відкритого списку, тому закритий не коштує нічого.
 */
export default function IconSelect({ id, value, options, onChange, className = "" }) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const listRef = useRef(null);
    const listId = useId();

    const selIndex = Math.max(
        0,
        options.findIndex((o) => o.value === value),
    );
    const selected = options[selIndex];

    useEffect(() => {
        if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
    }, [open, active]);

    const openList = () => {
        setActive(selIndex);
        setOpen(true);
    };

    const pick = (o) => {
        onChange(o.value);
        setOpen(false);
    };

    const onKeyDown = (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return openList();
            setActive((a) => Math.min(Math.max(a + (e.key === "ArrowDown" ? 1 : -1), 0), options.length - 1));
        } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open && options[active]) pick(options[active]);
            else openList();
        } else if (e.key === "Escape") {
            setOpen(false);
        }
    };

    return (
        <div
            className="relative"
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
            }}
        >
            <button
                type="button"
                id={id}
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => (open ? setOpen(false) : openList())}
                onKeyDown={onKeyDown}
                className={
                    "flex w-full items-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-2 text-left text-sm " +
                    "text-stone-900 focus:border-moss-600 focus:outline-none focus:ring-2 focus:ring-moss-600/25 " +
                    className
                }
            >
                <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
                <span aria-hidden="true" className="text-stone-400">
                    ▾
                </span>
            </button>

            {open && (
                <ul
                    id={listId}
                    role="listbox"
                    ref={listRef}
                    className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-md border border-stone-300 bg-white shadow-lg"
                >
                    {options.map((o, i) => (
                        <li
                            key={o.value}
                            role="option"
                            aria-selected={o.value === value}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                pick(o);
                            }}
                            onMouseEnter={() => setActive(i)}
                            className={
                                "flex cursor-pointer items-center gap-2 px-2 py-1 text-sm " +
                                (i === active ? "bg-moss-100 " : "") +
                                (o.value === value ? "font-medium" : "")
                            }
                        >
                            <Icon svg={o.preview?.()} size={44} />
                            <span className="min-w-0 flex-1">{o.label}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
