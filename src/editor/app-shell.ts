import { icon } from "@fortawesome/fontawesome-svg-core";
import {
  faArchway,
  faCircleInfo,
  faCube,
  faDoorOpen,
  faGear,
  faLock,
  faRotateLeft,
  faRotateRight,
  faStairs
} from "@fortawesome/free-solid-svg-icons";
import "@fontsource/bungee/latin-400.css";
import "@fontsource/gugi/latin-400.css";
import { DEFAULT_PAPER_SNAP_PERCENT } from "./snap-math.ts";
import "./styles.css";

const FOUR_PANE_WINDOW_ICON = `
  <svg class="four-pane-window-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <rect x="3" y="3" width="18" height="18" rx="0.5"></rect>
    <path d="M12 3v18M3 12h18"></path>
  </svg>
`;

const ROOF_ICON = `
  <svg class="roof-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M3 11.7c0-.6.3-1.2.8-1.6l6.9-5.8a2 2 0 0 1 2.6 0l6.9 5.8c.5.4.8 1 .8 1.6V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7.3Z"></path>
  </svg>
`;

export function mountAppShell(root: HTMLElement): void {
  root.innerHTML = `
    <main class="app-shell">
      <header class="topbar">
        <a class="lab-logo" href="https://make.kaist.ac.kr/" target="_blank" rel="noopener" title="Make Lab, KAIST">
          <img src="${import.meta.env.BASE_URL}make-lab.svg" width="741" height="115" alt="Make Lab" />
        </a>
        <span class="wordmark">MODUFOLD</span>
        <div class="topbar-actions">
          <input id="load-preset-input" type="file" accept="application/json,.json" hidden />
          <button class="topbar-button topbar-button-secondary" id="load-preset" type="button"><span>import</span></button>
          <button class="topbar-button" id="save-preset" type="button"><span>download</span></button>
        </div>
      </header>

      <aside class="toolrail" aria-label="Scene tools">
        <button class="tool" id="add-box" title="Box" aria-label="Box">
          <span class="tool-icon">${icon(faCube).html.join("")}</span>
        </button>
        <button class="tool" id="add-stair" title="Stairs" aria-label="Stairs">
          <span class="tool-icon">${icon(faStairs).html.join("")}</span>
        </button>
        <button class="tool" id="add-roof" title="Stepped roof" aria-label="Stepped roof">
          <span class="tool-icon">${ROOF_ICON}</span>
        </button>
        <button class="tool" id="add-door" title="Door" aria-label="Door opening on YZ plane">
          <span class="tool-icon">${icon(faDoorOpen).html.join("")}</span>
        </button>
        <button class="tool" id="add-arch" title="Arch" aria-label="Arched opening on YZ plane">
          <span class="tool-icon">${icon(faArchway).html.join("")}</span>
        </button>
        <button class="tool" id="add-window" title="Four-panel window" aria-label="Four-panel window opening on YZ plane">
          <span class="tool-icon">${FOUR_PANE_WINDOW_ICON}</span>
        </button>
        <div class="tool-spacer"></div>
        <button class="tool utility-tool" id="viewport-help-toggle" type="button" aria-expanded="false" aria-controls="viewport-help" title="Show interaction help" aria-label="Show interaction help">
          <span class="tool-icon" aria-hidden="true">${icon(faCircleInfo).html.join("")}</span>
        </button>
        <button class="tool utility-tool" id="diagnostics-toggle" type="button" aria-pressed="false" title="Open diagnostics">
          <span class="tool-icon" aria-hidden="true">${icon(faGear).html.join("")}</span>
        </button>
      </aside>

      <section class="viewport-wrap" aria-label="3D prism editor">
        <div class="viewport" id="viewport"></div>
        <div class="kirigami-loading" id="kirigami-loading" role="status" aria-live="polite" aria-label="Generating kirigami view" hidden>
          <span class="kirigami-loading-spinner" aria-hidden="true"></span>
          <span class="kirigami-loading-label">generating kirigami</span>
        </div>
        <button class="template-preview" id="template-preview" type="button" aria-label="Open latest two-dimensional kirigami template" title="Open template view" disabled></button>
        <section class="template-workspace" id="template-workspace" aria-label="Fabrication template view" hidden>
          <header class="template-workspace-header">
            <span>template</span>
            <div class="template-workspace-actions">
              <button id="template-cricut-export" type="button" disabled>cricut svg</button>
              <button id="template-cricut-perforated-export" type="button" title="Fold lines as perforation cuts: dashes for mountain folds, dots for valley folds" disabled hidden>perforated svg</button>
              <button id="template-print" type="button">print</button>
              <button class="template-workspace-close" id="template-workspace-close" type="button" aria-label="Close template view" title="Close template view">×</button>
            </div>
          </header>
          <div class="template-workspace-stage" id="template-workspace-stage" aria-label="Generated flat cutting and folding template"></div>
        </section>
        <div class="translation-gizmo" id="translation-gizmo" aria-label="Move selected module along a world axis" hidden></div>
        <div class="uniform-scale-control" id="uniform-scale-control">
          <div class="uniform-scale-slider-panel" id="uniform-scale-slider-panel" hidden>
            <output id="uniform-scale-output" for="uniform-scale-slider">100%</output>
            <input class="uniform-scale-slider" id="uniform-scale-slider" type="range" min="25" max="200" step="2.5" value="100" orient="vertical" aria-label="Uniform module scale percentage" />
          </div>
          <button class="uniform-scale-toggle" id="uniform-scale-toggle" type="button" aria-pressed="false" aria-label="Open uniform module scale" title="Uniform scale">
            <img src="${import.meta.env.BASE_URL}magnifier.svg" alt="" aria-hidden="true" />
          </button>
        </div>
        <div class="diagnostics-overlay" id="diagnostics-overlay" aria-label="Diagnostics" hidden>
          <section class="diagnostic-field">
            <header>
              <div><h2>Current JSON</h2><small id="diagnostic-json-meta">Current scene request</small></div>
              <button class="diagnostic-download" id="download-json" type="button">DOWNLOAD</button>
            </header>
            <textarea id="json-output" readonly spellcheck="false" aria-label="Current JSON"></textarea>
          </section>
          <section class="diagnostic-field">
            <header>
              <div><h2>Timestamped logs</h2><small id="diagnostic-log-meta">0 entries</small></div>
              <button class="diagnostic-download" id="download-logs" type="button">DOWNLOAD</button>
            </header>
            <textarea id="log-output" readonly spellcheck="false" aria-label="Timestamped logs"></textarea>
          </section>
        </div>
        <div class="viewport-help" id="viewport-help" role="status" hidden>Hover a face or cut edge to highlight · Drag the highlight to extend · Drag the fixed gizmo to move · Ctrl+C / Ctrl+V to copy / paste · Shift-click to add or remove · Drag background to orbit · Click background or Esc to deselect</div>
        <button class="snap-toggle" id="snap-toggle" aria-pressed="true" aria-label="Disable ${DEFAULT_PAPER_SNAP_PERCENT * 100}% position and scale snapping" title="Snapping locked to ${DEFAULT_PAPER_SNAP_PERCENT * 100}% of the fitted sheet">
          <span class="snap-lock-icon" aria-hidden="true">${icon(faLock).html.join("")}</span>
        </button>
        <button class="view-mode-toggle" id="view-mode-toggle" aria-pressed="false">kirigami</button>
      </section>

      <aside class="inspector" aria-label="Module inspector">
        <div class="panel-heading"><span>inspector</span><small id="selection-count">1 selected</small></div>
        <div class="layer-list" id="layer-list">
          <section class="layer-properties" id="layer-properties">
            <label class="name-field">
              <span>name</span>
              <input id="object-name" value="Box 01" />
            </label>
            <div class="field-group">
              <h2>size</h2>
              <div class="triplet" data-group="size">
                <label><span>W</span><input type="number" min="1" step="10" data-axis="x" /></label>
                <label><span>D</span><input type="number" min="1" step="10" data-axis="y" /></label>
                <label><span>H</span><input type="number" min="1" step="10" data-axis="z" /></label>
              </div>
            </div>
            <div class="field-group">
              <h2>position</h2>
              <div class="triplet" data-group="position">
                <label><span>X</span><input type="number" step="10" data-axis="x" /></label>
                <label><span>Y</span><input type="number" step="10" data-axis="y" /></label>
                <label><span>Z</span><input type="number" step="10" data-axis="z" /></label>
              </div>
            </div>
            <div class="field-group">
              <h2>rotation</h2>
              <div class="quarter-turns" id="quarter-turns" role="group" aria-label="Z-axis rotation">
                <button type="button" data-quarter-turn="0" aria-pressed="true">0°</button>
                <button type="button" data-quarter-turn="1" aria-pressed="false">90°</button>
                <button type="button" data-quarter-turn="2" aria-pressed="false">180°</button>
              </div>
            </div>
            <div class="field-group stair-controls" id="stair-controls" hidden>
              <h2 id="stepped-module-heading">staircase</h2>
              <label class="single-field"><span>steps</span><select id="stair-step-count">
                ${Array.from({ length: 11 }, (_, index) => `<option${index + 2 === 5 ? " selected" : ""}>${index + 2}</option>`).join("")}
              </select></label>
              <p id="stair-unit-readout"></p>
            </div>
            <div class="field-group window-controls" id="window-controls" hidden>
              <h2>window</h2>
              <label class="single-field"><span>type</span><select id="window-type" disabled>
                <option value="four-panel">4 panel</option>
              </select></label>
              <label class="window-panel-spacing-field">
                <span class="window-panel-spacing-heading"><span>panel spacing</span><output id="window-panel-spacing-output" for="window-panel-spacing">1</output></span>
                <span class="bounded-slider-row">
                  <span id="window-panel-spacing-min">1</span>
                  <input id="window-panel-spacing" type="range" min="1" max="2" step="any" value="1" aria-label="Window panel spacing" />
                  <span id="window-panel-spacing-max">2</span>
                </span>
              </label>
            </div>
            <div class="field-group arch-controls" id="arch-controls" hidden>
              <h2>arch</h2>
              <label class="single-field"><span>mode</span><select id="arch-mode">
                <option value="arch">arch</option>
                <option value="arcade">arcade</option>
              </select></label>
              <div id="arcade-controls" hidden>
                <label class="single-field"><span>arches</span><select id="arcade-arch-count">
                  ${Array.from({ length: 12 }, (_, index) => `<option>${index + 1}</option>`).join("")}
                </select></label>
                <label class="single-field"><span>pier</span><input id="arcade-pier-thickness" type="number" min="1" step="1" /></label>
                <label class="single-field"><span>supports</span><select id="arcade-supports">
                  <option value="none">none</option>
                  <option value="top">top</option>
                  <option value="bottom">bottom</option>
                  <option value="both">both</option>
                </select></label>
              </div>
            </div>
            <div class="field-group engine-group">
              <h2>engine</h2>
              <div class="engine-fields">
                <label><span>axis</span><select id="axis-order"><option>XZ</option><option>ZX</option></select></label>
                <label><span>fold</span><input id="fold-angle" type="number" min="0" max="180" step="5" value="90" /></label>
              </div>
            </div>
            <div class="field-group misc-group">
              <h2>misc.</h2>
              <div class="inspector-actions">
                <button class="duplicate-action" id="duplicate-box" type="button">duplicate</button>
                <button class="inspector-delete" id="delete-selection" type="button">delete</button>
                <button class="copy-json-action" id="copy-module-json" type="button">copy json</button>
              </div>
            </div>
          </section>
        </div>
        <div id="layer-properties-stash" hidden></div>
        <div class="history-actions" role="group" aria-label="Edit history">
          <button id="undo-change" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled>${icon(faRotateLeft).html.join("")}</button>
          <button id="redo-change" type="button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled>${icon(faRotateRight).html.join("")}</button>
        </div>
      </aside>
    </main>
  `;
}
