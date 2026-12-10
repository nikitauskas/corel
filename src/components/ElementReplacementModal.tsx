import { useMemo, useState } from "react";
import { getSidcMatchKey } from "../lib/sidc";
import DeltaNavigator, {
  findNodeBySidc,
  sidcPlaceholder,
} from "./DeltaNavigator";

import Test from "./Test";
import App from "./test/App";

export function ArrowRightIcon({
  className = "w-5 h-5 text-gray-400",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

interface SymbolPickerColumnProps {
  label: string;
  sidc: string | null;
  autoFocus?: boolean;
  allowedSidcKeys?: Set<string>;
  onSelect: (sidc: string) => void;
  onClear: () => void;
}

function SymbolPickerColumn({
  label,
  sidc,
  autoFocus = false,
  allowedSidcKeys,
  onSelect,
  onClear,
}: SymbolPickerColumnProps) {
  const node = useMemo(() => (sidc ? findNodeBySidc(sidc) : undefined), [sidc]);
  const icon = useMemo(() => (sidc ? sidcPlaceholder(sidc) : null), [sidc]);

  return (
    <div className="flex flex-col min-w-0 h-full rounded-xl p-3 overflow-hidden">
      <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2 shrink-0 text-center">
        {label}
      </div>

      {sidc ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-4 bg-black/40 border border-gray-700/60 rounded-xl text-center">
          <div className="w-16 h-16 flex items-center justify-center [&_svg]:w-full [&_svg]:h-full">
            {icon}
          </div>
          <div className="min-w-0 w-full">
            <div className="text-sm font-semibold text-gray-100 break-words">
              {node?.name_ua || sidc}
            </div>
            {node?.name_en && (
              <div className="text-xs text-gray-400 mt-0.5 break-words">
                {node.name_en}
              </div>
            )}
            <div className="text-[11px] font-mono text-gray-500 mt-1.5">
              {sidc}
            </div>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="mt-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 transition-colors cursor-pointer"
          >
            Edit
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0">
          <DeltaNavigator
            autoFocus={autoFocus}
            allowedSidcKeys={allowedSidcKeys}
            onSelect={(selectedNode) => {
              if (selectedNode.sidc) {
                onSelect(selectedNode.sidc);
              }
            }}
            className="h-full flex flex-col gap-2 text-[#d0d3da]"
          />
        </div>
      )}
    </div>
  );
}

interface ElementReplacementModalProps {
  initialPair?: [string, string] | null;
  csvSidcs?: string[];
  onSave: (pair: [string, string]) => void;
  onClose: () => void;
}

export function ElementReplacementModal({
  initialPair,
  csvSidcs,
  onSave,
  onClose,
}: ElementReplacementModalProps) {
  const [originalSidc, setOriginalSidc] = useState<string | null>(
    initialPair?.[0] ?? null,
  );
  const [replacementSidc, setReplacementSidc] = useState<string | null>(
    initialPair?.[1] ?? null,
  );
  const [showOnlyCsvSymbols, setShowOnlyCsvSymbols] = useState(false);

  const allowedSidcKeys = useMemo(() => {
    if (!showOnlyCsvSymbols) return undefined;
    return new Set((csvSidcs ?? []).map(getSidcMatchKey));
  }, [showOnlyCsvSymbols, csvSidcs]);

  const isEditing = Boolean(initialPair);
  const canSave = Boolean(originalSidc && replacementSidc);

  const handleSave = () => {
    if (originalSidc && replacementSidc) {
      onSave([originalSidc, replacementSidc]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-6xl h-[80vh] flex flex-col overflow-y-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-800 shrink-0">
          <h3 className="text-base font-semibold text-gray-100">
            {isEditing ? "Edit replacement" : "Add replacement"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-200 p-1 rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* 3 Columns */}
        {/* <div className="flex-1 min-h-0 grid grid-cols-[1fr_auto_1fr] gap-4 p-4 overflow-hidden">
          <SymbolPickerColumn
            label="Original Symbol"
            sidc={originalSidc}
            autoFocus={!isEditing}
            allowedSidcKeys={allowedSidcKeys}
            onSelect={setOriginalSidc}
            onClear={() => setOriginalSidc(null)}
          />

          <div className="flex items-center justify-center px-1">
            <div className="w-9 h-9 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center">
              <ArrowRightIcon className="w-5 h-5 text-blue-400" />
            </div>
          </div>

          <SymbolPickerColumn
            label="Replacement Symbol"
            sidc={replacementSidc}
            autoFocus={false}
            onSelect={setReplacementSidc}
            onClear={() => setReplacementSidc(null)}
          />
        </div>
        <div className="pb-4">
          <div className="text-xs text-[#7a8090] flex flex-wrap gap-x-4 gap-y-1 justify-center">
            <span>Type to search</span>
            <span>↑ ↓ Navigate</span>
            <span>↵ Select</span>
            <span>→ Open folder</span>
            <span>← / ⌫ Go back</span>
          </div>
        </div> */}

        <div className="pb-4 height-[900px]">
          <App sidcParam="10X31020001211000100" />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-t border-gray-800 bg-gray-900/95 shrink-0">
          <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showOnlyCsvSymbols}
              onChange={(e) => setShowOnlyCsvSymbols(e.target.checked)}
              className="w-4 h-4 accent-blue-500 cursor-pointer"
            />
            <span>Show only existing in CSV symbols to replace</span>
          </label>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed text-white transition-colors cursor-pointer"
            >
              {isEditing ? "Save replacement" : "Add replacement"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
