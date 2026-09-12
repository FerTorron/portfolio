import { describe, expect, it } from 'vitest';
import { JOYSTICK_RADIUS, joystickAxis, knobOffset } from './joystick';

describe('joystick táctil', () => {
  it('no mueve dentro de la zona muerta', () => {
    expect(joystickAxis(3, -4)).toEqual({ x: 0, y: 0 });
  });

  it('arrastrar hacia arriba en el DOM (y negativa) es arriba en pantalla', () => {
    expect(joystickAxis(0, -40)).toEqual({ x: 0, y: 1 });
    // Hasta el borde, corre.
    expect(joystickAxis(0, -JOYSTICK_RADIUS)).toEqual({ x: 0, y: 1, run: true });
    expect(joystickAxis(0, 40)).toEqual({ x: 0, y: -1 });
    expect(joystickAxis(40, 0)).toEqual({ x: 1, y: 0 });
    expect(joystickAxis(-40, 0)).toEqual({ x: -1, y: 0 });
  });

  it('usa las diagonales del teclado', () => {
    expect(joystickAxis(30, -30)).toEqual({ x: 1, y: 1 });
    expect(joystickAxis(-30, 30)).toEqual({ x: -1, y: -1 });
    // 20° sobre la horizontal todavía es derecha pura.
    expect(joystickAxis(40, -40 * Math.tan((20 * Math.PI) / 180))).toEqual({ x: 1, y: 0 });
  });

  it('la perilla no sale del borde', () => {
    const knob = knobOffset(300, 400);
    expect(Math.hypot(knob.x, knob.y)).toBeCloseTo(JOYSTICK_RADIUS);
    expect(knobOffset(10, 5)).toEqual({ x: 10, y: 5 });
  });
});
