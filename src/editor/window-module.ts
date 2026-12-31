export interface FourPaneWindowCut {
  suffix: "bottom-left" | "bottom-right" | "top-left" | "top-right";
  width: number;
  height: number;
  offsetY: number;
  offsetZ: number;
}

export const DEFAULT_WINDOW_PANEL_SPACING = 5;

export function maximumWindowPanelSpacing(
  width: number,
  height: number,
  minimumPaneSize = 1
): number {
  const smallerDimension = Math.min(width, height);
  const geometricMaximum = smallerDimension - minimumPaneSize * 2;
  const practicalMaximum = smallerDimension * 0.25;
  return Math.max(minimumPaneSize, Math.min(geometricMaximum, practicalMaximum));
}

export function layoutFourPaneWindowCuts(
  width: number,
  height: number,
  mullionWidth: number,
  mullionHeight = mullionWidth
): FourPaneWindowCut[] {
  const paneWidth = (width - mullionWidth) / 2;
  const paneHeight = (height - mullionHeight) / 2;
  if (paneWidth <= 0 || paneHeight <= 0) return [];

  const offsetY = (mullionWidth + paneWidth) / 2;
  const offsetZ = (mullionHeight + paneHeight) / 2;
  return [
    { suffix: "bottom-left", width: paneWidth, height: paneHeight, offsetY: -offsetY, offsetZ: -offsetZ },
    { suffix: "bottom-right", width: paneWidth, height: paneHeight, offsetY, offsetZ: -offsetZ },
    { suffix: "top-left", width: paneWidth, height: paneHeight, offsetY: -offsetY, offsetZ },
    { suffix: "top-right", width: paneWidth, height: paneHeight, offsetY, offsetZ }
  ];
}
