export interface PanelSourceRecord {
  kind: "solid" | "cut";
  moduleId?: string;
  solidPattern?: "arcade" | "facade";
  stepIndex?: number;
}

/** Resolves a panel only when every contributing solid belongs to one semantic module. */
export function resolveEditablePanelSourceId(
  sourceIds: readonly string[],
  records: ReadonlyMap<string, PanelSourceRecord>
): string | null {
  const uniqueIds = Array.from(new Set(sourceIds));
  if (uniqueIds.length === 0) return null;
  const sourceRecords = uniqueIds.map((id) => records.get(id));
  if (sourceRecords.some((record) => !record || record.kind !== "solid")) return null;
  const moduleIds = new Set(sourceRecords.map((record) => record!.moduleId).filter(Boolean));
  const moduleId = moduleIds.size === 1 ? [...moduleIds][0] : undefined;
  if (moduleId && sourceRecords.every((record) => record!.moduleId === moduleId)) {
    return Array.from(records.entries())
      .filter(([, record]) => record.moduleId === moduleId)
      .sort(([, first], [, second]) => (first.stepIndex ?? 0) - (second.stepIndex ?? 0))[0]?.[0] ?? uniqueIds[0]!;
  }
  if (uniqueIds.length !== 1 || sourceRecords[0]!.moduleId) return null;
  return uniqueIds[0]!;
}
