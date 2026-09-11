declare global {
  interface Window {
    /** Renders por componente del HUD, solo en desarrollo (para medir renders de más). */
    __hudRenders?: Record<string, number>;
  }
}

export function countRender(name: string) {
  if (!import.meta.env.DEV) return;
  const counts = (window.__hudRenders ??= {});
  counts[name] = (counts[name] ?? 0) + 1;
}
