export type DiagnosticState = "success" | "working" | "error";

interface DiagnosticLogEntry {
  timestamp: string;
  title: string;
  detail: string;
  state: DiagnosticState;
}

export interface DiagnosticsController {
  clearCurrent(): void;
  downloadCurrentJson(): void;
  downloadLogs(): void;
  printLatestTemplate(): void;
  refresh(): void;
  setCurrent(value: unknown, label: string): void;
  showResult(title: string, detail: string, state: DiagnosticState): void;
  toggle(): void;
}

interface DiagnosticsElements {
  connection: HTMLButtonElement;
  jsonMeta: HTMLElement;
  jsonOutput: HTMLTextAreaElement;
  logMeta: HTMLElement;
  logOutput: HTMLTextAreaElement;
  overlay: HTMLElement;
  root: HTMLElement;
  templatePreview: HTMLButtonElement;
  toggle: HTMLButtonElement;
  viewport: HTMLElement;
}

interface DiagnosticsOptions {
  buildCurrentRequest(): unknown;
  closeTransientControls(): void;
  elements: DiagnosticsElements;
  getModuleCount(): number;
}

export function createDiagnosticsController(options: DiagnosticsOptions): DiagnosticsController {
  const { elements } = options;
  const logs: DiagnosticLogEntry[] = [];
  let currentJson: unknown = null;
  let currentLabel = "Current scene";
  let open = false;

  function refresh(): void {
    const value = currentJson ?? { request: options.buildCurrentRequest() };
    elements.jsonOutput.value = JSON.stringify(value, null, 2);
    elements.logOutput.value = logs.map((entry) =>
      `[${entry.timestamp}] ${entry.state.toUpperCase()}  ${entry.title}\n${entry.detail}`
    ).join("\n\n");
    const moduleCount = options.getModuleCount();
    elements.jsonMeta.textContent = `${currentLabel} · ${moduleCount} box${moduleCount === 1 ? "" : "es"}`;
    elements.logMeta.textContent = `${logs.length} ${logs.length === 1 ? "entry" : "entries"}`;
  }

  function downloadText(contents: string, filename: string, type: string): void {
    const download = document.createElement("a");
    const url = URL.createObjectURL(new Blob([contents], { type }));
    download.href = url;
    download.download = filename;
    download.click();
    elements.viewport.dataset.lastDiagnosticDownload = filename;
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function timestamp(): string {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  const controller: DiagnosticsController = {
    clearCurrent(): void {
      currentJson = null;
      currentLabel = "Current scene";
      refresh();
    },

    downloadCurrentJson(): void {
      downloadText(elements.jsonOutput.value, `kirigami-current-${timestamp()}.json`, "application/json");
    },

    downloadLogs(): void {
      downloadText(elements.logOutput.value, `kirigami-logs-${timestamp()}.txt`, "text/plain");
    },

    printLatestTemplate(): void {
      if (elements.templatePreview.dataset.ready !== "true") return;
      const invokedAt = new Date().toISOString();
      elements.templatePreview.dataset.printInvokedAt = invokedAt;
      elements.viewport.dataset.printInvokedAt = invokedAt;
      controller.showResult(
        "Print dialog opened",
        "Latest kirigami template prepared for A4 portrait printing.",
        "success"
      );
      window.print();
    },

    refresh,

    setCurrent(value, label): void {
      currentJson = value;
      currentLabel = label;
      refresh();
    },

    showResult(title, detail, state): void {
      logs.push({ timestamp: new Date().toISOString(), title, detail, state });
      if (logs.length > 250) logs.shift();
      elements.toggle.dataset.state = state;
      elements.toggle.dataset.unread = String(!open);
      elements.toggle.title = `${title}: ${detail}`;
      refresh();
    },

    toggle(): void {
      options.closeTransientControls();
      open = !open;
      elements.overlay.hidden = !open;
      elements.toggle.classList.toggle("active", open);
      elements.toggle.setAttribute("aria-pressed", String(open));
      elements.toggle.title = open ? "Close diagnostics" : "Open diagnostics";
      elements.toggle.dataset.unread = "false";
      elements.connection.classList.toggle("active", open);
      elements.connection.setAttribute("aria-pressed", String(open));
      elements.connection.title = open ? "Close diagnostics" : "Open diagnostics";
      elements.root.dataset.diagnosticsOpen = String(open);
      if (open) refresh();
    }
  };

  return controller;
}
