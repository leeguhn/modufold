export interface EditorHistory<T> {
  canRedo(): boolean;
  canUndo(): boolean;
  commit(value: T): boolean;
  redo(): T | null;
  reset(value: T): void;
  undo(): T | null;
}

export function createEditorHistory<T>(limit = 100): EditorHistory<T> {
  let entries: T[] = [];
  let index = -1;
  const clone = (value: T): T => structuredClone(value);

  return {
    canRedo: () => index >= 0 && index < entries.length - 1,
    canUndo: () => index > 0,
    commit(value) {
      const next = clone(value);
      if (index >= 0 && JSON.stringify(entries[index]) === JSON.stringify(next)) return false;
      entries = entries.slice(0, index + 1);
      entries.push(next);
      if (entries.length > limit) entries.shift();
      index = entries.length - 1;
      return true;
    },
    redo() {
      if (index >= entries.length - 1) return null;
      index += 1;
      return clone(entries[index]!);
    },
    reset(value) {
      entries = [clone(value)];
      index = 0;
    },
    undo() {
      if (index <= 0) return null;
      index -= 1;
      return clone(entries[index]!);
    }
  };
}
