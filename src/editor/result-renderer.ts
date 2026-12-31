import * as THREE from "three";
import type {
  EngineLine,
  EngineMesh,
  TemplateGeometry,
  Vector3Tuple
} from "./protocol.ts";
import { visibleSpineIntervals } from "./template-spine.ts";
import { addVisibleSelectionEdges } from "./selection-edge-visual.ts";

export interface KirigamiResultRenderer {
  buildScene(
    paperMeshes: EngineMesh[],
    paperSpine: EngineLine,
    panelMeshes: EngineMesh[],
    hinges: EngineLine[]
  ): void;
  renderTemplate(template: TemplateGeometry): void;
  availableSourceIds(): string[];
  previewSourceTransform(sourceIds: readonly string[] | null, transform?: THREE.Matrix4): void;
  setTemplateSelectedSourceIds(sourceIds: readonly string[]): void;
  sourceIdsAtRaycaster(raycaster: THREE.Raycaster): string[];
  setSelectedSourceIds(sourceIds: readonly string[]): void;
  clearScene(): void;
  dispose(): void;
}

export function createKirigamiResultRenderer(
  group: THREE.Group,
  templateHost: HTMLButtonElement,
  templateWorkspaceHost: HTMLElement
): KirigamiResultRenderer {
  const panelObjects: THREE.Mesh[] = [];
  let selectedSourceIds = new Set<string>();
  let templateSelectedSourceIds = new Set<string>();

  function syncPanelSelection(): void {
    panelObjects.forEach((mesh) => {
      const sourceIds = mesh.userData.sourceIds as string[];
      const selected = sourceIds.some((sourceId) => selectedSourceIds.has(sourceId));
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.color.setHex(selected ? 0x9d9d9d : 0xd8d8d8);
      material.opacity = selected ? 0.9 : 0.7;
    });
  }

  function syncTemplateSelection(): void {
    templateWorkspaceHost.querySelectorAll<SVGElement>(".template-panel-hit, .template-module-outline").forEach((element) => {
      const sourceIds = decodeTemplateSourceIds(element.dataset.sourceIds);
      element.classList.toggle(
        "selected",
        sourceIds.some((sourceId) => templateSelectedSourceIds.has(sourceId))
      );
    });
  }

  function resetPanelPreview(mesh: THREE.Mesh): void {
    mesh.position.set(0, 0, 0);
    mesh.quaternion.identity();
    mesh.scale.set(1, 1, 1);
    mesh.updateMatrix();
    mesh.updateMatrixWorld(true);
  }

  function addEngineLine(
    lineData: EngineLine,
    parameters: THREE.LineDashedMaterialParameters
  ): void {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      lineData.points.map((point) => new THREE.Vector3(...point))
    );
    const line = new THREE.Line(geometry, new THREE.LineDashedMaterial(parameters));
    line.name = lineData.id;
    line.renderOrder = 4;
    line.computeLineDistances();
    group.add(line);
  }

  return {
    clearScene(): void {
      disposeGroup(group);
      panelObjects.length = 0;
      selectedSourceIds.clear();
      templateSelectedSourceIds.clear();
    },

    buildScene(paperMeshes, paperSpine, panelMeshes, hinges): void {
      disposeGroup(group);
      panelObjects.length = 0;
      for (const paper of paperMeshes) {
        const geometry = engineMeshGeometry(paper);
        const material = new THREE.MeshStandardMaterial({
          color: 0xeeeeee,
          roughness: 0.9,
          metalness: 0,
          depthWrite: true,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
          side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = paper.id;
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry, 1),
          new THREE.LineBasicMaterial({ color: 0x333333, transparent: true, opacity: 0.9 })
        );
        edges.renderOrder = 2;
        mesh.add(edges);
        group.add(mesh);
      }

      for (const panel of panelMeshes) {
        const geometry = engineMeshGeometry(panel);
        const material = new THREE.MeshStandardMaterial({
          color: 0xd8d8d8,
          roughness: 0.84,
          metalness: 0,
          opacity: 0.7,
          transparent: true,
          depthWrite: true,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
          side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = panel.id;
        mesh.userData.sourceIds = panel.sourceIds ?? [];
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry, 1),
          new THREE.LineDashedMaterial({
            color: 0x111111,
            dashSize: 8,
            gapSize: 5,
            depthTest: false
          })
        );
        edges.computeLineDistances();
        edges.renderOrder = 2;
        addVisibleSelectionEdges(edges, 1);
        mesh.add(edges);
        group.add(mesh);
        panelObjects.push(mesh);
      }

      addEngineLine(paperSpine, {
        color: 0x111111,
        dashSize: 16,
        gapSize: 8,
        depthTest: false
      });

      for (const hinge of hinges) {
        addEngineLine(hinge, {
          color: 0x111111,
          dashSize: hinge.foldSign === "INWARD" ? 14 : 6,
          gapSize: hinge.foldSign === "INWARD" ? 7 : 9,
          depthTest: true,
          depthWrite: false
        });
      }
      syncPanelSelection();
    },

    renderTemplate(template): void {
      const bounds = template.paperBounds;
      const width = Math.max(bounds.maxX - bounds.minX, 1);
      const height = Math.max(bounds.maxY - bounds.minY, 1);
      const viewMinX = bounds.minX;
      const viewMinY = -bounds.maxY;
      const rotatedViewMinX = -viewMinY - height;
      const rotatedViewMinY = viewMinX;
      const rotatedViewWidth = height;
      const rotatedViewHeight = width;
      const paperOpeningLines = template.paperMeshes
        .flatMap(meshBoundarySegments)
        .filter(([first, second]) => !isPaperPerimeterSegment(first, second, bounds));
      const boundaryLines = [
        ...paperOpeningLines.map((segment) => ({ segment, panelId: "", sourceIds: [] as string[] })),
        ...template.panelMeshes.flatMap((mesh) =>
          meshBoundarySegments(mesh).map((segment) => ({
            segment,
            panelId: mesh.id,
            sourceIds: mesh.sourceIds ?? []
          }))
        )
      ];
      const panelHitMarkup = template.panelMeshes.map((mesh) => {
        const sourceIds = mesh.sourceIds ?? [];
        const encodedSourceIds = encodeURIComponent(JSON.stringify(sourceIds));
        const pathData = templateMeshTrianglePathData(mesh);
        return `<path class="template-panel-hit" data-panel-id="${escapeAttribute(mesh.id)}" data-source-ids="${encodedSourceIds}" d="${pathData}" role="button" tabindex="0" aria-label="Select source module for flattened panel" />`;
      }).join("");

      const lineMarkup = boundaryLines.map(({ segment: [first, second] }) => {
        return `<line class="template-cut" x1="${first[0]}" y1="${-first[1]}" x2="${second[0]}" y2="${-second[1]}" />`;
      }).join("");
      const moduleOutlineMarkup = boundaryLines
        .filter(({ sourceIds }) => sourceIds.length > 0)
        .map(({ segment: [first, second], sourceIds }) =>
          `<line class="template-module-outline" x1="${first[0]}" y1="${-first[1]}" x2="${second[0]}" y2="${-second[1]}" data-source-ids="${encodeURIComponent(JSON.stringify(sourceIds))}" />`
        ).join("");
      const edgeHitMarkup = boundaryLines
        .filter(({ sourceIds }) => sourceIds.length > 0)
        .map(({ segment: [first, second], panelId, sourceIds }) =>
          `<line class="template-module-edge" x1="${first[0]}" y1="${-first[1]}" x2="${second[0]}" y2="${-second[1]}" data-panel-id="${escapeAttribute(panelId)}" data-source-ids="${encodeURIComponent(JSON.stringify(sourceIds))}" aria-hidden="true" />`
        ).join("");
      const hingeMarkup = template.hinges.map((hinge) => {
        const [first, second] = hinge.points;
        const foldClass = hinge.foldSign === "INWARD" ? "mountain" : "valley";
        return `<g class="template-hinge ${foldClass}">
          <line class="template-hinge-mask" x1="${first[0]}" y1="${-first[1]}" x2="${second[0]}" y2="${-second[1]}" />
          <line class="template-fold" x1="${first[0]}" y1="${-first[1]}" x2="${second[0]}" y2="${-second[1]}" />
        </g>`;
      }).join("");

      const paperWidth = bounds.maxX - bounds.minX;
      const paperHeight = bounds.maxY - bounds.minY;
      const [spineStart, spineEnd] = template.spine.points;
      const spineMarkup = visibleSpineIntervals(
        template.panelMeshes,
        template.spineX,
        spineStart[1],
        spineEnd[1]
      ).map(([firstY, secondY]) =>
        `<line class="template-spine" x1="${template.spineX}" y1="${-firstY}" x2="${template.spineX}" y2="${-secondY}" />`
      ).join("");

      const templateMarkup = `<svg viewBox="${rotatedViewMinX} ${rotatedViewMinY} ${rotatedViewWidth} ${rotatedViewHeight}" role="img" aria-label="Generated flat cutting and folding template">
        <g transform="rotate(90)">
          <rect class="template-paper" x="${bounds.minX}" y="${-bounds.maxY}" width="${paperWidth}" height="${paperHeight}" />
          <g class="template-panel-hit-regions">${panelHitMarkup}</g>
          ${lineMarkup}
          <g class="template-module-outlines">${moduleOutlineMarkup}</g>
          ${hingeMarkup}
          ${spineMarkup}
          <g class="template-module-edge-regions">${edgeHitMarkup}</g>
        </g>
      </svg>`;
      templateHost.innerHTML = templateMarkup;
      templateWorkspaceHost.innerHTML = templateMarkup;
      templateHost.style.aspectRatio = `${rotatedViewWidth} / ${rotatedViewHeight}`;
      templateWorkspaceHost.style.aspectRatio = `${rotatedViewWidth} / ${rotatedViewHeight}`;
      templateHost.dataset.orientation = "portrait";
      templateHost.dataset.rotation = "90";
      templateHost.dataset.stale = "false";
      templateHost.dataset.ready = "true";
      templateWorkspaceHost.dataset.orientation = "portrait";
      templateWorkspaceHost.dataset.rotation = "90";
      templateWorkspaceHost.dataset.stale = "false";
      templateWorkspaceHost.dataset.ready = "true";
      templateHost.disabled = false;
      syncTemplateSelection();
    },

    availableSourceIds(): string[] {
      return Array.from(new Set(panelObjects.flatMap((mesh) =>
        mesh.userData.sourceIds as string[]
      )));
    },

    previewSourceTransform(sourceIds, transform): void {
      const selectedSources = new Set(sourceIds ?? []);
      panelObjects.forEach((mesh) => {
        const panelSourceIds = mesh.userData.sourceIds as string[];
        const belongsOnlyToSelection = panelSourceIds.length > 0 &&
          panelSourceIds.every((sourceId) => selectedSources.has(sourceId));
        if (!belongsOnlyToSelection || !transform) {
          resetPanelPreview(mesh);
          return;
        }
        transform.decompose(mesh.position, mesh.quaternion, mesh.scale);
        mesh.updateMatrix();
        mesh.updateMatrixWorld(true);
      });
    },

    sourceIdsAtRaycaster(raycaster): string[] {
      const hit = raycaster.intersectObjects(panelObjects, false)[0];
      return hit ? [...((hit.object.userData.sourceIds as string[]) ?? [])] : [];
    },

    setTemplateSelectedSourceIds(sourceIds): void {
      templateSelectedSourceIds = new Set(sourceIds);
      syncTemplateSelection();
    },

    setSelectedSourceIds(sourceIds): void {
      selectedSourceIds = new Set(sourceIds);
      syncPanelSelection();
    },

    dispose(): void {
      disposeGroup(group);
      panelObjects.length = 0;
    }
  };
}

function engineMeshGeometry(mesh: EngineMesh): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(mesh.positions, 3));
  geometry.setIndex(mesh.indices);
  geometry.computeVertexNormals();
  return geometry;
}

function isPaperPerimeterSegment(
  first: Vector3Tuple,
  second: Vector3Tuple,
  bounds: TemplateGeometry["paperBounds"]
): boolean {
  const tolerance = 1e-4;
  return [bounds.minX, bounds.maxX].some((x) =>
    Math.abs(first[0] - x) <= tolerance && Math.abs(second[0] - x) <= tolerance
  ) || [bounds.minY, bounds.maxY].some((y) =>
    Math.abs(first[1] - y) <= tolerance && Math.abs(second[1] - y) <= tolerance
  );
}

function meshBoundarySegments(mesh: EngineMesh): Array<[Vector3Tuple, Vector3Tuple]> {
  const edgeCounts = new Map<string, { count: number; first: number; second: number }>();
  for (let index = 0; index < mesh.indices.length; index += 3) {
    const triangle = mesh.indices.slice(index, index + 3);
    for (const [first, second] of [
      [triangle[0]!, triangle[1]!],
      [triangle[1]!, triangle[2]!],
      [triangle[2]!, triangle[0]!]
    ]) {
      const low = Math.min(first, second);
      const high = Math.max(first, second);
      const key = `${low}:${high}`;
      const edge = edgeCounts.get(key);
      if (edge) edge.count += 1;
      else edgeCounts.set(key, { count: 1, first, second });
    }
  }
  return Array.from(edgeCounts.values())
    .filter((edge) => edge.count === 1)
    .map((edge) => [meshPoint(mesh, edge.first), meshPoint(mesh, edge.second)]);
}

function meshPoint(mesh: EngineMesh, index: number): Vector3Tuple {
  const offset = index * 3;
  return [
    mesh.positions[offset] ?? 0,
    mesh.positions[offset + 1] ?? 0,
    mesh.positions[offset + 2] ?? 0
  ];
}

export function templateMeshTrianglePathData(mesh: EngineMesh): string {
  const paths: string[] = [];
  for (let index = 0; index < mesh.indices.length; index += 3) {
    const first = meshPoint(mesh, mesh.indices[index]!);
    const second = meshPoint(mesh, mesh.indices[index + 1]!);
    const third = meshPoint(mesh, mesh.indices[index + 2]!);
    paths.push(`M ${first[0]} ${-first[1]} L ${second[0]} ${-second[1]} L ${third[0]} ${-third[1]} Z`);
  }
  return paths.join(" ");
}

export function decodeTemplateSourceIds(value: string | undefined): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(value));
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : [];
  } catch {
    return [];
  }
}

function escapeAttribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.LineSegments)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => material.dispose());
  });
  group.clear();
}
