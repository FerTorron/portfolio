/*
 * Vista del mapa grande: centro en unidades de mundo y zoom en píxeles físicos por
 * unidad. Para dibujar, el zoom se redondea a entero y el origen a píxel entero: cada
 * tile es un bloque parejo, como el resto del pixel art. Lógica pura, testeada en
 * map-view.test.ts.
 */

export interface MapBounds {
  originX: number;
  originZ: number;
  width: number;
  depth: number;
}

/** Tamaño del área del mapa en píxeles físicos. */
export interface MapSize {
  width: number;
  height: number;
}

export interface MapView {
  cx: number;
  cz: number;
  /** Continuo mientras se pellizca o se usa la rueda; se redondea al dibujar. */
  zoom: number;
}

export const MAX_ZOOM = 40;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** El zoom más chico que muestra el mapa entero. */
export function minZoom(bounds: MapBounds, size: MapSize) {
  return Math.max(1, Math.floor(Math.min(size.width / bounds.width, size.height / bounds.depth)));
}

export function drawScale(view: MapView, bounds: MapBounds, size: MapSize) {
  return clamp(Math.round(view.zoom), minZoom(bounds, size), MAX_ZOOM);
}

/** Centro limitado para no mostrar vacío; en un eje donde el mapa entra entero, centrado. */
export function clampView(view: MapView, bounds: MapBounds, size: MapSize): MapView {
  const zoom = clamp(view.zoom, minZoom(bounds, size), MAX_ZOOM);
  const scale = drawScale({ ...view, zoom }, bounds, size);
  const axis = (center: number, origin: number, extent: number, halfVisible: number) =>
    extent <= halfVisible * 2 ? origin + extent / 2 : clamp(center, origin + halfVisible, origin + extent - halfVisible);
  return {
    cx: axis(view.cx, bounds.originX, bounds.width, size.width / 2 / scale),
    cz: axis(view.cz, bounds.originZ, bounds.depth, size.height / 2 / scale),
    zoom,
  };
}

export const fitView = (bounds: MapBounds, size: MapSize): MapView =>
  clampView({ cx: 0, cz: 0, zoom: minZoom(bounds, size) }, bounds, size);

export const focusOn = (x: number, z: number, zoom: number, bounds: MapBounds, size: MapSize): MapView =>
  clampView({ cx: x, cz: z, zoom }, bounds, size);

/** Escala entera y posición (en píxeles enteros) de la esquina del mapa dentro del área. */
export function mapOrigin(view: MapView, bounds: MapBounds, size: MapSize) {
  const scale = drawScale(view, bounds, size);
  return {
    scale,
    x: Math.round(size.width / 2 - (view.cx - bounds.originX) * scale),
    y: Math.round(size.height / 2 - (view.cz - bounds.originZ) * scale),
  };
}

export function worldToMap(x: number, z: number, view: MapView, bounds: MapBounds, size: MapSize) {
  const o = mapOrigin(view, bounds, size);
  return { x: o.x + (x - bounds.originX) * o.scale, y: o.y + (z - bounds.originZ) * o.scale };
}

export function mapToWorld(px: number, py: number, view: MapView, bounds: MapBounds, size: MapSize) {
  const o = mapOrigin(view, bounds, size);
  return { x: bounds.originX + (px - o.x) / o.scale, z: bounds.originZ + (py - o.y) / o.scale };
}

/** Zoom que deja quieto el punto del mundo que está bajo el ancla (cursor o centro del pellizco). */
export function zoomAt(view: MapView, factor: number, anchorX: number, anchorY: number, bounds: MapBounds, size: MapSize): MapView {
  const anchor = mapToWorld(anchorX, anchorY, view, bounds, size);
  const zoom = clamp(view.zoom * factor, minZoom(bounds, size), MAX_ZOOM);
  const scale = drawScale({ ...view, zoom }, bounds, size);
  return clampView(
    { cx: anchor.x - (anchorX - size.width / 2) / scale, cz: anchor.z - (anchorY - size.height / 2) / scale, zoom },
    bounds,
    size,
  );
}

/** Arrastrar el mapa: el contenido sigue al dedo o al mouse. */
export function panBy(view: MapView, dxPx: number, dyPx: number, bounds: MapBounds, size: MapSize): MapView {
  const scale = drawScale(view, bounds, size);
  return clampView({ ...view, cx: view.cx - dxPx / scale, cz: view.cz - dyPx / scale }, bounds, size);
}
