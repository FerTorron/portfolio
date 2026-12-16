/** Dirección pedida en coordenadas de pantalla: x hacia la derecha, y hacia arriba. */
export interface Axis {
  x: number;
  y: number;
  /** Shift apretado o el joystick llevado hasta el borde: corre. */
  run?: boolean;
  /** Modo Martín en el celular: el botón Tirar está apretado (la AK tira mientras tanto). */
  fire?: boolean;
}

// `event.code` es la tecla física: WASD funciona igual con teclados AZERTY o Dvorak.
const UP = ['KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const RUN = ['ShiftLeft', 'ShiftRight'];
const MOVEMENT = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...RUN]);
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const INTERACT = 'KeyE';
const ATTACK = 'Space';
export type Shortcut = 'KeyC' | 'KeyM' | 'KeyR' | 'KeyF' | 'KeyN' | 'KeyT' | 'KeyQ' | 'Digit1' | 'Digit2' | 'Digit3' | 'Digit4';
const SHORTCUTS: readonly Shortcut[] = ['KeyC', 'KeyM', 'KeyR', 'KeyF', 'KeyN', 'KeyT', 'KeyQ', 'Digit1', 'Digit2', 'Digit3', 'Digit4'];
const asShortcut = (code: string) => SHORTCUTS.find((shortcut) => shortcut === code);
// El slider del reloj también: con él enfocado, las flechas lo mueven a él y no al personaje.
const TEXT_INPUT_TYPES = new Set(['text', 'number', 'search', 'email', 'password', 'url', 'tel', 'range']);

/**
 * Teclas que le pertenecen al elemento enfocado: cualquier tecla en un campo de
 * texto o en un select (un select cerrado salta a la opción que empieza con la
 * letra apretada). Un checkbox, un botón o un link enfocados no bloquean al juego.
 */
const belongsToFocusedElement = (event: KeyboardEvent) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(target.type);
  return target instanceof HTMLSelectElement;
};

export class KeyboardInput {
  /** Se llama al apretar E (sin repetición automática). */
  onInteract: (() => void) | null = null;
  /** Modo Martín: Espacio pega o tira. Apagado, Espacio hace lo de siempre. */
  attackEnabled = false;
  /** Se llama al apretar Espacio con el modo Martín prendido. */
  onAttack: (() => void) | null = null;
  private attackHeld = false;
  /** Atajos sin repetición automática: C (personaje), M (mapa), R (girar la cámara) y F (modo foto). */
  onShortcut: ((shortcut: Shortcut) => void) | null = null;

  private readonly pressed = new Set<string>();
  private movementEnabled = true;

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

  /**
   * Con el movimiento apagado (por ejemplo, con un overlay abierto) se sueltan todas
   * las teclas y las flechas vuelven a scrollear la página. E sigue funcionando.
   */
  get enabled() {
    return this.movementEnabled;
  }

  set enabled(value: boolean) {
    this.movementEnabled = value;
    if (!value) this.releaseAll();
  }

  axis(): Axis {
    const held = (codes: string[]) => codes.some((code) => this.pressed.has(code));
    return {
      x: (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0),
      y: (held(UP) ? 1 : 0) - (held(DOWN) ? 1 : 0),
      run: held(RUN),
    };
  }

  readonly releaseAll = () => {
    this.pressed.clear();
    this.attackHeld = false;
  };

  /** Espacio sigue apretado (la AK tira mientras tanto). */
  get attacking() {
    return this.attackHeld && this.attackEnabled && this.movementEnabled;
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true });
    window.removeEventListener('keyup', this.handleKeyUp, { capture: true });
    window.removeEventListener('blur', this.releaseAll);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.pressed.clear();
    this.onInteract = null;
    this.onAttack = null;
    this.onShortcut = null;
  }

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    // En macOS, mientras Cmd está apretado no llegan los keyup de las demás teclas:
    // cualquier atajo con Cmd suelta todo para que nada quede trabado.
    if (event.metaKey) {
      this.releaseAll();
      return;
    }
    // Escribir en un campo (por ejemplo, el panel de debug) no mueve al personaje.
    if (belongsToFocusedElement(event) || event.ctrlKey || event.altKey) return;

    // Espacio tira solo con el modo Martín y caminando: con un overlay abierto activa el botón enfocado.
    if (event.code === ATTACK && this.attackEnabled && this.movementEnabled) {
      // Sin esto la página scrollea o se aprieta el botón del HUD que quedó enfocado.
      event.preventDefault();
      this.attackHeld = true;
      if (!event.repeat) this.onAttack?.();
      return;
    }
    if (event.code === INTERACT) {
      // Con la tecla mantenida el sistema repite keydown: sin esto abriría y cerraría en loop.
      if (!event.repeat) this.onInteract?.();
      return;
    }
    const shortcut = asShortcut(event.code);
    if (shortcut) {
      if (!event.repeat) this.onShortcut?.(shortcut);
      return;
    }

    if (!this.movementEnabled || !MOVEMENT.has(event.code)) return;
    this.pressed.add(event.code);
    if (ARROWS.has(event.code)) event.preventDefault();
  };

  private readonly handleKeyUp = (event: KeyboardEvent) => {
    if (event.key === 'Meta') this.releaseAll();
    if (event.code === ATTACK) this.attackHeld = false;
    this.pressed.delete(event.code);
  };

  private readonly handleVisibility = () => {
    if (document.visibilityState === 'hidden') this.releaseAll();
  };
}
