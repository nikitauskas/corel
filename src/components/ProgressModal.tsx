import type { GenerationProgress } from "../generator";

interface ProgressModalProps {
  title: string;
  progress?: GenerationProgress;
}

export function ProgressModal({ title, progress }: ProgressModalProps) {
  const step = progress?.step ?? 1;
  const totalSteps = progress?.totalSteps ?? 5;
  const label = progress?.label ?? "Preparing…";
  const detail = progress?.detail;
  const percent = progress?.percent ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-sm mx-4 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-3 border-blue-500 border-t-transparent rounded-full animate-spin shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
              {title}
            </p>
            <p className="text-sm font-semibold text-gray-100 truncate">
              {step}/{totalSteps} {label}
            </p>
          </div>
          <span className="text-sm font-semibold tabular-nums text-blue-400 shrink-0">
            {percent}%
          </span>
        </div>

        <div className="w-full h-2.5 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-500 rounded-full transition-all duration-150 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>

        {detail && (
          <p className="text-xs text-gray-400 truncate text-right">{detail}</p>
        )}
      </div>
    </div>
  );
}
