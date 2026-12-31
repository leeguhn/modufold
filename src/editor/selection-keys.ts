interface KeyTarget {
  isContentEditable?: boolean;
  tagName?: string;
}

interface DeselectKeyEvent {
  key: string;
  target: KeyTarget | EventTarget | null;
}

const TEXT_ENTRY_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Escape clears the module selection, except while typing in a field or
 * when it is closing the template workspace.
 */
export function isDeselectKey(event: DeselectKeyEvent, templateOpen: boolean): boolean {
  if (event.key !== "Escape" || templateOpen) return false;
  const target = event.target as KeyTarget | null;
  if (target?.isContentEditable) return false;
  return !TEXT_ENTRY_TAGS.has(target?.tagName ?? "");
}
