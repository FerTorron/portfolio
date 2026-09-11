import type { Axis } from './input';

/*
 * Joystick virtual para pantallas táctiles. Convierte el arrastre del dedo (en px,
 * con y hacia abajo como en el DOM) en la misma dirección de pantalla que el teclado.
 */

export const JOYSTICK_RADIUS = 48;
const DEAD_ZONE = 0.22;

/**
 * Dirección para un arrastre de (dx, dy) desde el centro. Dentro de la zona muerta
 * no hay movimiento; afuera se usa una de las 8 direcciones del teclado, así el
 * personaje camina igual con los dos controles.
 */
export function joystickAxis(dx: number, dy: number, radius = JOYSTICK_RADIUS): Axis {
  const distance = Math.hypot(dx, dy);
  if (distance < radius * DEAD_ZONE) return { x: 0, y: 0 };
  const angle = Math.atan2(-dy, dx);
  const sector = Math.round(angle / (Math.PI / 4));
  const snapped = (sector * Math.PI) / 4;
  const round = (value: number) => (Math.abs(value) < 1e-9 ? 0 : Math.sign(value));
  return { x: round(Math.cos(snapped)), y: round(Math.sin(snapped)) };
}

/** Posición de la perilla, limitada al borde del joystick. */
export function knobOffset(dx: number, dy: number, radius = JOYSTICK_RADIUS) {
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) return { x: dx, y: dy };
  return { x: (dx / distance) * radius, y: (dy / distance) * radius };
}
