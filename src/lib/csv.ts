import { createTimeSlicedYielder } from "./async-yield";

export interface CsvRow {
  "app6d type"?: string;
  "overlay name"?: string;
  "object id"?: string;
  "app6d sidc"?: string;
  "objects count"?: string;
  name?: string;
  "status of presence"?: string;
  "coordinates(mgrs)"?: string;
  "coordinates(wgs,yx)"?: string;
  // 'observation date/time'?: string;
  // 'updating datetime'?: string;
  // 'closest settlement'?: string;
  // 'distance from FLT (km)'?: string;
  comments?: string;
  "object creator"?: string;
  // 'object last editor'?: string;
  // 'object creation date/time'?: string;
  // 'Додаткова інформація'?: string;
  Ідентифікація?: string;
  // 'Час виявлення'?: string;
  "Вище формування"?: string;
  "Штаб / тактична група / індикатор хибності"?: string;
  Ешелон?: string;
  // 'Сектор 1'?: string;
  // 'Сектор 2'?: string;
  // 'Категорія'?: string;
  // 'Показник стану експлуатації'?: string;
  // 'Клас'?: string;
  // 'Мобільність'?: string;
  // 'Зауваження штабу'?: string;
  // 'Надійність / достовірність'?: string;
  // dd_asset?: string;
  // dd_munition?: string;
  // dd_munition_quantity?: string;
  // dd_auto_guidance?: string;
  // 'Класифікатор стану експлуатації'?: string;
  // 'Пілотований'?: string;
  // 'Висота'?: string;
  // 'Тип джерела'?: string;
  // area?: string;
  // 'Тривалість готовності'?: string;
}

function replaceSymbol(str: string, oldSymbolPosition: number, newSymbol: string) {
  return str.substring(0, oldSymbolPosition) + newSymbol + str.substring(oldSymbolPosition + 1);
}

export async function parseCSV<T = CsvRow>(
  csvContent: string,
  onProgress?: (fraction: number, detail?: string) => void,
  signal?: AbortSignal,
  barsDamageRepresentation = false,
): Promise<T[]> {
  const maybeYield = createTimeSlicedYielder(16, signal);
  const lines: string[] = [];
  let inQuotes = false;
  let currentLine = "";

  for (let i = 0; i < csvContent.length; i++) {
    const char = csvContent[i];
    if (char === '"') {
      inQuotes = !inQuotes;
      currentLine += char;
    } else if (char === "\n" && !inQuotes) {
      lines.push(currentLine);
      currentLine = "";
    } else if (char === "\r" && !inQuotes) {
      // skip
    } else {
      currentLine += char;
    }

    if ((i & 4095) === 0 && (await maybeYield())) {
      onProgress?.((i / csvContent.length) * 0.3, "Splitting CSV lines…");
    }
  }
  if (currentLine) lines.push(currentLine);

  const result: T[] = [];
  if (lines.length === 0) return result;

  const headers = parseCSVLine(lines[0]).map((h) => h.trim());
  const totalRows = Math.max(1, lines.length - 1);
  for (let i = 1; i < lines.length; i++) {
    const lineStr = lines[i].trim();
    if (!lineStr) continue;
    const values = parseCSVLine(lines[i]);
    const obj: Record<string, string> = {};
    headers.forEach((header, index) => {
      let value = values[index] ?? "";
      if (!barsDamageRepresentation && header === "app6d sidc" && value !== "") {
        value = replaceSymbol(value, 6, "0");
      }
      obj[header] = value;
    });
    result.push(obj as unknown as T);

    if ((i & 63) === 0 && (await maybeYield())) {
      onProgress?.(0.3 + (i / totalRows) * 0.7, `${i} / ${totalRows} rows`);
    }
  }

  onProgress?.(1, `${result.length} rows`);
  return result;
}

export function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let currentValue = "";

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        currentValue += '"'; // escaped quote
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(currentValue);
      currentValue = "";
    } else if (char === "\r" && !inQuotes) {
      // skip
    } else if (char === "\n" && !inQuotes) {
      // skip or keep? usually handled by outer split, but if trailing
    } else {
      currentValue += char;
    }
  }
  result.push(currentValue);
  return result;
}
