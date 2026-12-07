//import ms from "milsymbol-delta/delta";
import { /*renderMilSymToSvg,*/ renderMilSymPreviewToSvg } from "./scid-delta-symbols-min.js";

import { createTimeSlicedYielder } from "./async-yield";
import { ICON_RAW_SVGS } from "./icon-assets";

export const STANDARD_ICON_SIZE_MM = 7.932;

/**
 * Icons that differ from the default size (7.932 mm) or default priority (5).
 */
export const ICON_CONFIG_OVERRIDES: Record<
  string,
  {
    height?: number;
    priority?: number;
  }
> = {
  Error: {
    priority: 10,
  },

  Enemy: {
    height: STANDARD_ICON_SIZE_MM + 3,
    priority: 8,
  },

  "Точка старту НРК": {
    priority: 6,
  },
  "Бойова броньована машина (ББМ, БМП)": {
    priority: 6,
  },
  "Точка злету БпЛА літакового типу": {
    priority: 6,
  },

  "Радіоелектронна боротьба": {
    priority: 3,
  },
  "Радіоелектронна боротьба - Створення перешкод": {
    priority: 3,
  },
  "Радіоелектронна боротьба - Перехоплення": {
    priority: 3,
  },
  "Радіоелектронна боротьба - Радіопеленгація": {
    priority: 3,
  },
  "Постачання ресурсів": {
    priority: 3,
  },
  РЛС: {
    priority: 3,
  },

  "Піхотний підрозділ": {
    priority: 8,
  },

  "Особа з гвинтівкою": {
    height: 6,
    priority: 2,
  },

  "Стик (між частинами та підрозділами)": {
    height: 6.84,
    priority: 10,
  },
  "Автомобіль медичної евакуації": {
    height: 20,
    priority: 4,
  },
  "Пункт проведення медичної евакуації (MEDEVAC) Пункт прийому о/с на борт": {
    height: 20,
    priority: 4,
  },
};

/**
 * Standard icon ordering to maintain fixed index mappings (#icon-mapping-${idx}).
 */
export const KNOWN_ICON_ORDER = [
  "Error",
  "Enemy",
  "Точка старту НРК",
  "Бойова броньована машина (ББМ, БМП)",
  "Точка злету БпЛА літакового типу",
  "Радіоелектронна боротьба",
  "Радіоелектронна боротьба - Створення перешкод",
  "Радіоелектронна боротьба - Перехоплення",
  "Радіоелектронна боротьба - Радіопеленгація",
  "Постачання ресурсів",
  "РЛС",
  "Медичний підрозділ",
  "Підрозділ польової артилерії",
  "Важкий міномет",
  "Середній міномет",
  "Розвідувальний артилерійський підрозділ",
  "Механізований підрозділ",
  "Середній кулемет",
  "Легкий кулемет",
  "Кулемет",
  "Підрозділ зв'язку",
  "Важкий кулемет",
  "Радіоретрансляція",
  "Радіоелектронна боротьба - Аналіз",
  "Радіопеленгація",
  "Підрозділ безпілотних літальних апаратів (БпЛА)",
  "Безпілотний наземний транспортний засіб",
  "Мінометний підрозділ",
  "Підрозділ безпілотних наземних апаратів",
  "Інженерний підрозділ",
  "Спільне вогневе забезпечення",
  "Антена",
  "Антена радіомовного передавача",
  "Перехоплення (пошук та запис)",
  "Пошук",
  "Середня польова гармата",
  "Гвинтівка",
  "Радіоелектронна боротьба - Пошук",
  "Точка злету БпЛА вертикального зльоту / посадки",
  "Піхотний підрозділ",
  "Середня гаубиця",
  "Легка гаубиця",
  "Особа з гвинтівкою",
  "Стик (між частинами та підрозділами)",
  "Легка пускова установка ЗРК",
  "Автомобіль медичної евакуації",
  "Зенітний ракетний підрозділ",
  "Пункт проведення медичної евакуації (MEDEVAC) Пункт прийому о/с на борт",
];

/**
 * Programmatically generated mapping dictionary.
 * Combines KNOWN_ICON_ORDER & any auto-discovered icons from ICON_RAW_SVGS,
 * applying default height/priority unless overridden in ICON_CONFIG_OVERRIDES.
 */
export const mappingSVGs: Record<
  string,
  {
    height: number;
    priority: number;
  }
> = {};

for (const key of KNOWN_ICON_ORDER) {
  const override = ICON_CONFIG_OVERRIDES[key];
  mappingSVGs[key] = {
    height: override?.height ?? STANDARD_ICON_SIZE_MM,
    priority: override?.priority ?? 5,
  };
}

for (const key of Object.keys(ICON_RAW_SVGS)) {
  if (
    !mappingSVGs[key] &&
    key !== "Damaged" &&
    key !== "Destroyed" &&
    !key.startsWith("!")
  ) {
    const override = ICON_CONFIG_OVERRIDES[key];
    mappingSVGs[key] = {
      height: override?.height ?? STANDARD_ICON_SIZE_MM,
      priority: override?.priority ?? 5,
    };
  }
}

const ICON_VIEWBOX_PADDING = 0;

/**
 * Parses an SVG string, computes its scale to match targetHeightMm,
 * and returns the <g id="icon-mapping-${idx}"> symbol block, any hoisted <defs>,
 * and the rendered size in mm.
 */
function buildIconSymbolDef(
  iconContent: string,
  label: string,
  targetHeightMm: number,
  idx: number,
): {
  defsContent: string;
  symbolContent: string;
  renderedSize: { width: number; height: number };
} {
  const viewBoxMatch = iconContent.match(/viewBox="([^"]+)"/);
  const viewBoxStr = viewBoxMatch ? viewBoxMatch[1] : "0 0 100 100";
  const parts = viewBoxStr
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const minX = parts[0] || 0;
  const minY = parts[1] || 0;
  const svgWidth = parts[2] || 100;
  const svgHeight = parts[3] || 100;

  const innerSvgMatch = iconContent.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  const innerSvg = innerSvgMatch ? innerSvgMatch[1] : "";

  let defsContent = "";
  const defsMatch = innerSvg.match(/<defs>([\s\S]*?)<\/defs>/i);
  if (defsMatch) {
    defsContent = `\n    <!-- Hoisted defs for ${label} -->\n    ${defsMatch[1]}`;
  }
  const geometry = innerSvg.replace(/<defs>[\s\S]*?<\/defs>/i, "");

  const contentH = svgHeight - 2 * ICON_VIEWBOX_PADDING;
  const contentW = svgWidth - 2 * ICON_VIEWBOX_PADDING;
  const scale = 0.21;//targetHeightMm / (contentH > 0 ? contentH : svgHeight);
  const scaledW = svgWidth * scale;
  const scaledH = svgHeight * scale;
  const scaledContentW = contentW * scale;
  const scaledContentH = contentH * scale;

  const symbolId = `icon-mapping-${idx}`;

  const isWhiteVerticalLine = (pathTag: string) => {
    const stroke = /stroke="(#FFFFFF|#FFF|white)"/i.test(pathTag);
    const d = /\sd="([^"]*)"/.exec(pathTag)?.[1];
    if (!stroke || !d) return false;

    // Only "M x1 y1 L x2 y2" with x1 === x2 (vertical line)
    const m = /^\s*M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*L\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*$/i.exec(d);
    return !!m && parseFloat(m[1]) === parseFloat(m[3]);
  };

  const removeWhiteVerticalGroups = (svg: string) =>
    svg.replace(
      // innermost <g>...</g> (no nested <g> inside)
      /<g\b[^>]*>(?:(?!<g\b)[\s\S])*?<\/g>/g,
      (group: string) => {
        const paths = group.match(/<path\b[^>]*>/g);
        if (!paths) return group; // no paths -> keep
        return paths.every(isWhiteVerticalLine) ? '' : group;
      }
    );

  const symbolContent = `
    <g id="${symbolId}">
      <!-- ${label}: content=${scaledContentW.toFixed(4)}x${scaledContentH.toFixed(4)}mm (target=${targetHeightMm}mm), total with padding=${scaledW.toFixed(4)}x${scaledH.toFixed(4)}mm -->
      <g transform="scale(${scale}) translate(${-minX}, ${-minY})">
        ${removeWhiteVerticalGroups(geometry)}
      </g>
    </g>`;

  return {
    defsContent,
    symbolContent,
    renderedSize: {
      width: scaledContentW,
      height: scaledContentH,
    },
  };
}

/**
 * Builds <defs> symbol definitions for index 0 ("Error" fallback)
 * and for each unique SIDC using milsymbol-delta, yielding periodically
 * so the UI stays responsive.
 */
export async function buildIconsDefs(
  sidcs: string[] = [],
  onProgress?: (fraction: number, detail?: string) => void,
  signal?: AbortSignal,
): Promise<{
  generatedIconsDefs: string;
  iconRenderedSizes: { width: number; height: number }[];
  sidcToMappingIdx: Map<string, number>;
  customIconCount: number;
}> {
  const maybeYield = createTimeSlicedYielder(16, signal);
  const iconRenderedSizes: { width: number; height: number }[] = [];
  const sidcToMappingIdx = new Map<string, number>();
  let iconsDefsContent = "";
  let iconsSymbolsContent = "";
  let customIconCount = 0;

  // Index 0: Error fallback icon
  const errorSvg = ICON_RAW_SVGS.Error;
  if (errorSvg) {
    const { defsContent, symbolContent, renderedSize } = buildIconSymbolDef(
      errorSvg,
      "Error",
      STANDARD_ICON_SIZE_MM,
      0,
    );
    iconsDefsContent += defsContent;
    iconsSymbolsContent += symbolContent;
    iconRenderedSizes.push(renderedSize);
    customIconCount++;
  } else {
    iconRenderedSizes.push({
      width: STANDARD_ICON_SIZE_MM,
      height: STANDARD_ICON_SIZE_MM,
    });
  }

  // Index 1..N: One <g id="icon-mapping-..."> per unique valid SIDC
  const total = Math.max(1, sidcs.length);
  for (let i = 0; i < sidcs.length; i++) {
    const rawSidc = sidcs[i];
    const sidc = rawSidc.trim();
    if (!sidc || sidcToMappingIdx.has(sidc)) continue;

    try {
      const options = {
        //width: 40,
        //height: 40,
        padding: 10,
        sidc,
        coordinates: [
          [10, 10],
        ],
      };

      const padding = 10;
      const iconContent = renderMilSymPreviewToSvg(options, padding);

      const idx = iconRenderedSizes.length;
      const { defsContent, symbolContent, renderedSize } = buildIconSymbolDef(
        iconContent,
        sidc,
        STANDARD_ICON_SIZE_MM,
        idx,
      );

      iconsDefsContent += defsContent;
      iconsSymbolsContent += symbolContent;
      iconRenderedSizes.push(renderedSize);
      sidcToMappingIdx.set(sidc, idx);
      customIconCount++;
    } catch (e) {
      console.warn(`Warning: Failed to generate milsymbol for SIDC '${sidc}':`, e);
    }

    if (await maybeYield()) {
      onProgress?.((i + 1) / total, `${i + 1} / ${sidcs.length} icons`);
    }
  }

  onProgress?.(1, `${sidcs.length} icons`);
  const generatedIconsDefs = `  <defs>\n${iconsDefsContent}\n${iconsSymbolsContent}\n  </defs>`;

  return {
    generatedIconsDefs,
    iconRenderedSizes,
    sidcToMappingIdx,
    customIconCount,
  };
}
