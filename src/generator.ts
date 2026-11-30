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
  };
}

export async function generateSVGFromCSV(
  csvContent: string,
  mgrsTL = STARTING_MGRS_TL,
  formatConfig: MapFormatConfig = MAP_FORMATS[2],
  layerColors: Record<string, string> = {},
  lineOverrides: LineOverrides = { lines: {}, areas: {} },
): Promise<GenerateResult> {
  // 1. Parse CSV
  const csvData = parseCSV(csvContent);

  // 2. Load icon defs from unique SIDCs in CSV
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
  } = buildIconsDefs(uniqueSidcs);

  // 3. Build map context
  const map = createMapContext(formatConfig, mgrsTL);

  // 4. Lines
  const unitsSpearationLinesSVGs = buildLUnitsSpearationLinesSVGs(
    csvData,
    map.project,
    map.inWindow,
    lineOverrides,
    map.projectWgs,
  );

  // 5. Map objects

  const preparedObjects = buildMapObjects(
    csvData,
    iconRenderedSizes,
    sidcToMappingIdx,
    map.project,
    map.inWindow,
    layerColors,
    map.projectWgs,
  );

  resolveOverlappingRenderPoints(preparedObjects);

  const mapObjectsSVGs = renderElementsSVG(preparedObjects);

  const overlappingCount = preparedObjects.filter(
    (el) => el.status !== "idle",
  ).length;

  // 6. Final SVG
  const svgContent = buildFinalSvg(
    map,
    generatedIconsDefs,
    unitsSpearationLinesSVGs,
    mapObjectsSVGs,
  );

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
    },
  };
}
