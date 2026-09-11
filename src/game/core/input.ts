/** Dirección pedida en coordenadas de pantalla: x hacia la derecha, y hacia arriba. */
export interface Axis {
  x: number;
  y: number;
}

// `event.code` es la tecla física: WASD funciona igual con teclados AZERTY o Dvorak.
const UP = ['KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const MOVEMENT = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT]);
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

const TEXT_INPUT_TYPES = new Set(['text', 'number', 'search', 'email', 'password', 'url', 'tel']);

/**
 * Teclas que le pertenecen al elemento enfocado: cualquier tecla en un campo de
 * texto, y las flechas en un select. Un checkbox o un botón enfocados (por
 * ejemplo, después de tocar el panel de debug) no bloquean el movimiento.
 */
const belongsToFocusedElement = (event: KeyboardEvent) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(target.type);
  // Un select cerrado y enfocado salta a la opción que empieza con la letra apretada.
  if (target instanceof HTMLSelectElement) return true;
  return false;
};

export class KeyboardInput {
  private readonly pressed = new Set<string>();

  constructor() {
    // Fase de captura: corre antes que cualquier stopPropagation de la página (el panel
    // de debug corta las teclas que ocurren adentro). Si se perdiera un keyup, la
    // tecla quedaría apretada para siempre.
    window.addEventListener('keydown', this.handleKeyDown, { capture: true });
    window.addEventListener('keyup', this.handleKeyUp, { capture: true });
    // Si la ventana pierde el foco no llega el keyup: sin esto el personaje sigue caminando solo.
    window.addEventListener('blur', this.releaseAll);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  axis(): Axis {
    const held = (codes: string[]) => codes.some((code) => this.pressed.has(code));
    return {
      x: (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0),
      y: (held(UP) ? 1 : 0) - (held(DOWN) ? 1 : 0),
    };
  }

  readonly releaseAll = () => {
    this.pressed.clear();
  };

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true });
    window.removeEventListener('keyup', this.handleKeyUp, { capture: true });
    window.removeEventListener('blur', this.releaseAll);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.pressed.clear();
  }

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    // En macOS, mientras Cmd está apretado no llegan los keyup de las demás teclas:
    // cualquier atajo con Cmd suelta todo para que nada quede trabado.
    if (event.metaKey) {
      this.releaseAll();
      return;
    }
    // Escribir en un campo (por ejemplo, el panel de debug) no mueve al personaje.
    if (!MOVEMENT.has(event.code) || belongsToFocusedElement(event)) return;
    if (event.ctrlKey || event.altKey) return;
    this.pressed.add(event.code);
    if (ARROWS.has(event.code)) event.preventDefault();
  };

  private readonly handleKeyUp = (event: KeyboardEvent) => {
    if (event.key === 'Meta') this.releaseAll();
    this.pressed.delete(event.code);
  };

  private readonly handleVisibility = () => {
    if (document.visibilityState === 'hidden') this.releaseAll();
  };
}
