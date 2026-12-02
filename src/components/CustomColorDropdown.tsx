import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PaletteColor } from "../lib/palette";

interface Props {
  value: string;
  onChange: (color: string) => void;
  palette: PaletteColor[];
}

const MENU_WIDTH = 192; // w-48
const MENU_MAX_HEIGHT = 224; // max-h-56
const GAP = 4;

export function CustomColorDropdown({ value, onChange, palette }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number }>({
    left: 0,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Position the menu relative to the button (flip up if no space below)
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const left = Math.max(8, rect.right - MENU_WIDTH);

    if (spaceBelow < MENU_MAX_HEIGHT + GAP && rect.top > spaceBelow) {
      setPos({ bottom: window.innerHeight - rect.top + GAP, left });
    } else {
      setPos({ top: rect.bottom + GAP, left });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const close = (e: Event) => {
      // Don't close when scrolling inside the menu itself
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const current = palette.find(
    (c) => c.value.toLowerCase() === value.toLowerCase(),
  );

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 bg-gray-900 border border-gray-700 hover:border-gray-500 rounded px-2 py-1 cursor-pointer"
      >
        <span
          className="w-4 h-4 rounded border border-gray-600"
          style={{ backgroundColor: value }}
        />
        <span className="text-xs text-gray-300 max-w-[80px] truncate">
          {current?.name ?? value}
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: MENU_WIDTH,
              maxHeight: MENU_MAX_HEIGHT,
            }}
            className="overflow-y-auto bg-gray-900 border border-gray-700 rounded-lg shadow-2xl z-50 py-1"
          >
            {palette.length === 0 && (
              <p className="px-3 py-2 text-xs text-gray-500">Palette is empty</p>
            )}
            {palette.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onChange(c.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-800 cursor-pointer ${current?.id === c.id ? "bg-gray-800" : ""
                  }`}
              >
                <span
                  className="w-4 h-4 rounded border border-gray-600 shrink-0"
                  style={{ backgroundColor: c.value }}
                />
                <span className="text-xs text-gray-200 truncate">{c.name}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}