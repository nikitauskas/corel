import {
  type GenerationProgress,
  type OnProgressCallback,
  yieldToMain,
} from "./lib/async-yield";
import { parseCSV } from "./lib/csv";
import { createMapContext, type MapFormatConfig } from "./lib/geo";
import { buildIconsDefs } from "./lib/icons";
import {
  buildLUnitsSpearationLinesSVGs,
  type LineOverrides,
} from "./lib/lines";
import { buildMapObjects } from "./lib/map-objects";
import { renderElementsSVG } from "./lib/render-objects-svg";
import { resolveOverlappingRenderPoints } from "./lib/resolve-overlaps";
import {
  applySidcReplacement,
  buildSidcReplacementMap,
  getSidcMatchKey,
} from "./lib/sidc";
import { buildFinalSvg } from "./lib/svg";

export const STARTING_MGRS_TL = "37UBP9708043769"; // '37UCP6621499963';
// 37UCQ7535004353 - kramik
// 37UBP9669644135 - myrny
export const MAP_FORMATS: MapFormatConfig[] = [
  {
    name: "1:10000",
    scale: 10_000,
    widthMm: 1810,
    heightMm: 1810,
  },
  {
    name: "1:15000",
    scale: 15_000,
    widthMm: 1810,
    heightMm: 1810,
  },
  {
    name: "1:25000",
    scale: 25_000,
    widthMm: 1810,
    heightMm: 1810,
  },
  {
    name: "1:50000",
    scale: 50_000,
    widthMm: 1810,
    heightMm: 1810,
  },
];

export interface GenerateResult {
  svgContent: string;
  filename: string;
  stats: {
    format: string;
    widthMm: number;
    heightMm: number;
    mgrsTL: string;
    pointsInWindow: number;
    overlapping: number;
    customIconCount: number;
    linesCount: number;
    overlayNames: string[];
    usedIcons: string[];
    missedIcons: string[];
    csvSidcs: string[];
  };
}

export type { GenerationProgress, OnProgressCallback };

export async function generateSVGFromCSV(
  csvContent: string,
  mgrsTL = STARTING_MGRS_TL,
  formatConfig: MapFormatConfig = MAP_FORMATS[2],
  layerColors: Record<string, string> = {},
  lineOverrides: LineOverrides = { lines: {}, areas: {} },
  onProgress?: OnProgressCallback,
  signal?: AbortSignal,
  barsDamageRepresentation = false,
  elementReplacements: [string, string][] = [],
): Promise<GenerateResult> {
  const TOTAL_STEPS = 5;
  const report = (
    step: number,
    label: string,
    startPct: number,
    endPct: number,
    fraction: number,
    detail?: string,
  ) => {
    const clamped = Math.max(0, Math.min(1, fraction));
    const percent = Math.round(startPct + (endPct - startPct) * clamped);
    onProgress?.({
      step,
      totalSteps: TOTAL_STEPS,
      label,
      detail,
      percent,
    });
  };

  // 1/5. Parse CSV
  report(1, "Parsing CSV", 0, 15, 0);
  await yieldToMain(signal);
  const csvData = await parseCSV(
    csvContent,
    (f, detail) => report(1, "Parsing CSV", 0, 15, f, detail),
    signal,
    barsDamageRepresentation,
  );

  // Capture original CSV SIDCs before applying replacements
  const csvSidcs = Array.from(
    new Set(
      csvData.map((r) => r["app6d sidc"]?.trim() || "").filter(Boolean),
    ),
  );

  // Apply element SIDC replacements while preserving wildcard fields (friend/enemy, status, HQ, amplifier)
  if (elementReplacements.length > 0) {
    const replacementMap = buildSidcReplacementMap(elementReplacements);
    for (const row of csvData) {
      const sidc = row["app6d sidc"]?.trim();
      if (!sidc) continue;
      const replTemplate = replacementMap.get(getSidcMatchKey(sidc));
      if (replTemplate) {
        row["app6d sidc"] = applySidcReplacement(sidc, replTemplate);
      }
    }
  }

  // 2/5. Load icon defs from unique SIDCs in CSV
  report(2, "Generating symbol icons", 15, 45, 0);
  await yieldToMain(signal);
  const uniqueSidcs = Array.from(
    new Set(
      csvData.map((r) => r["app6d sidc"]?.trim() || "").filter(Boolean),
    ),
  );
  const {
    generatedIconsDefs,
    iconRenderedSizes,
    sidcToMappingIdx,
    customIconCount,
  } = await buildIconsDefs(
    uniqueSidcs,
    (f, detail) => report(2, "Generating symbol icons", 15, 45, f, detail),
    signal,
  );

  // 3/5. Build map context & Lines
  report(3, "Building lines & areas", 45, 60, 0);
  await yieldToMain(signal);
  const map = createMapContext(formatConfig, mgrsTL);
  const unitsSpearationLinesSVGs = await buildLUnitsSpearationLinesSVGs(
    csvData,
    map.project,
    map.inWindow,
    lineOverrides,
    map.projectWgs,
    (f, detail) => report(3, "Building lines & areas", 45, 60, f, detail),
    signal,
  );

  // 4/5. Map objects & overlap resolution
  report(4, "Placing map objects", 60, 88, 0);
  await yieldToMain(signal);
  const preparedObjects = await buildMapObjects(
    csvData,
    iconRenderedSizes,
    sidcToMappingIdx,
    map.project,
    map.inWindow,
    layerColors,
    map.projectWgs,
    (f, detail) => report(4, "Placing map objects", 60, 88, f * 0.65, detail),
    signal,
    barsDamageRepresentation,
  );

  await resolveOverlappingRenderPoints(
    preparedObjects,
    (f, detail) =>
      report(4, "Placing map objects", 60, 88, 0.65 + f * 0.35, detail),
    signal,
  );

  // 5/5. Render elements & Final SVG
  report(5, "Rendering final SVG", 88, 100, 0);
  await yieldToMain(signal);
  const mapObjectsSVGs = await renderElementsSVG(
    preparedObjects,
    (f, detail) => report(5, "Rendering final SVG", 88, 100, f * 0.85, detail),
    signal,
  );

  const overlappingCount = preparedObjects.filter(
    (el) => el.status !== "idle",
  ).length;

  const svgContent = buildFinalSvg(
    map,
    generatedIconsDefs,
    unitsSpearationLinesSVGs,
    mapObjectsSVGs,
  );
  report(5, "Rendering final SVG", 88, 100, 1, "Complete");

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const scaleK =
    formatConfig.scale >= 1000
      ? `${formatConfig.scale / 1000}k`
      : `${formatConfig.scale}`;

  const filename =
    formatConfig.outputFilename ||
    `${timestamp}_${formatConfig.widthMm}x${formatConfig.heightMm}_${scaleK}.svg`;

  // Stats
  const overlayNames = Array.from(
    new Set(csvData.map((r) => r["overlay name"]).filter(Boolean) as string[]),
  );

  const usedIcons = new Set<string>();
  const missedIcons = new Set<string>();

  for (const obj of preparedObjects) {
    if (obj.isExcluded) {
      missedIcons.add(`[excluded] ${obj.ptApp6dType}`);
    } else if (!obj.hasSpecificIcon) {
      missedIcons.add(obj.ptApp6dType);
    } else {
      usedIcons.add(obj.ptApp6dType);
    }
  }

  return {
    svgContent,
    filename,
    stats: {
      format: formatConfig.name ?? `1:${formatConfig.scale}`,
      widthMm: formatConfig.widthMm,
      heightMm: formatConfig.heightMm,
      mgrsTL,
      pointsInWindow: mapObjectsSVGs.length,
      overlapping: overlappingCount,
      customIconCount,
      linesCount: unitsSpearationLinesSVGs.join("\n").split("<path").length - 1,
      overlayNames,
      usedIcons: Array.from(usedIcons),
      missedIcons: Array.from(missedIcons),
      csvSidcs,
    },
  };
}
