export interface MilSymRenderOptions {
  sidc: string;
  width?: number;
  height?: number;
  padding?: number;
  coordinates?: number[][];
  [key: string]: unknown;
}

export function renderMilSymPreviewToSvg(
  options: MilSymRenderOptions,
  padding?: number,
): string;

export function renderMilSymToSvg(
  options: MilSymRenderOptions,
  ...args: unknown[]
): string;
