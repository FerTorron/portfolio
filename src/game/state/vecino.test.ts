import { describe, expect, it } from 'vitest';
import { PALETTE_TOKENS } from '@/game/core/palette';
import { measureText } from '@/game/core/pixel-font';
import { OPCIONES_ESTILO, PERSONAJE_POR_DEFECTO } from './store';
import {
  BARRIOS,
  FIRMA,
  MRZ_LARGO,
  NOMBRE_MAX,
  SEXOS,
  archivoDni,
  avatarDe,
  barrioDe,
  fechaDni,
  firmaDe,
  hoyIso,
  lineaMrz,
  nombreValido,
  numeroDeVecino,
  parseVecino,
} from './vecino';

const NOMBRES = Array.from({ length: 300 }, (_, i) => `vecino${i}`);

describe('DNI de Vice Aires', () => {
  it('el mismo nombre arma siempre el mismo avatar, sin importar mayúsculas ni espacios', () => {
    expect(avatarDe('Ferchoo', 'hombre')).toEqual(avatarDe('  ferchoo ', 'hombre'));
    expect(numeroDeVecino('Ferchoo', 'mujer')).toBe(numeroDeVecino('FERCHOO', 'mujer'));
  });

  it('cada nombre y cada sexo arman una persona distinta', () => {
    for (const sexo of SEXOS) {
      const avatares = new Set(NOMBRES.map((nombre) => JSON.stringify(avatarDe(nombre, sexo))));
      expect(avatares.size, sexo).toBe(NOMBRES.length);
    }
    expect(avatarDe('ferchoo', 'mujer')).not.toEqual(avatarDe('ferchoo', 'hombre'));
    expect(new Set(NOMBRES.map((nombre) => numeroDeVecino(nombre, 'mujer'))).size).toBe(NOMBRES.length);
  });

  it('el avatar usa solo tokens de la paleta y estilos que existen', () => {
    for (const sexo of SEXOS) {
      for (const nombre of NOMBRES) {
        const avatar = avatarDe(nombre, sexo);
        expect(Object.keys(avatar).sort()).toEqual(Object.keys(PERSONAJE_POR_DEFECTO).sort());
        for (const slot of ['skin', 'hair', 'shirt', 'pants'] as const) expect(PALETTE_TOKENS).toContain(avatar[slot]);
        for (const slot of Object.keys(OPCIONES_ESTILO) as (keyof typeof OPCIONES_ESTILO)[]) {
          expect(OPCIONES_ESTILO[slot] as readonly string[]).toContain(avatar[slot]);
        }
        expect(avatar.shirt).not.toBe(avatar.pants);
      }
    }
  });

  it('el sexo se nota: pestañas y pollera para mujer, barba y bigote para hombre', () => {
    const mujeres = NOMBRES.map((nombre) => avatarDe(nombre, 'mujer'));
    const hombres = NOMBRES.map((nombre) => avatarDe(nombre, 'hombre'));
    expect(mujeres.every((a) => a.cara === 'pestanas' && a.barba === 'ninguna')).toBe(true);
    expect(hombres.every((a) => a.cara === 'simple' && a.abajo !== 'pollera')).toBe(true);
    expect(hombres.some((a) => a.barba !== 'ninguna')).toBe(true);
    expect(mujeres.some((a) => a.abajo === 'pollera')).toBe(true);
  });

  it('valida nombres que entran en el carnet y que la fuente pixel sabe dibujar', () => {
    for (const nombre of ['ferchoo', 'José María', "O'Brien", 'Ñandú 2', 'fer.torron', 'Ana-Lía']) expect(nombreValido(nombre), nombre).toBe(true);
    for (const nombre of ['a', '', '   ', 'x'.repeat(NOMBRE_MAX + 1), 'fer😎', 'fer_torron', '<script>']) expect(nombreValido(nombre), nombre).toBe(false);
  });

  it('todo lo que se escribe en el carnet entra en su lugar', () => {
    expect(measureText('W'.repeat(NOMBRE_MAX))).toBeLessThanOrEqual(107);
    for (const barrio of BARRIOS) expect(measureText(barrio), barrio).toBeLessThanOrEqual(53);
    expect(barrioDe('ferchoo', 'hombre')).toBe(barrioDe('Ferchoo', 'hombre'));
    expect(numeroDeVecino('ferchoo', 'hombre')).toMatch(/^\d{2}\.\d{3}\.\d{3}$/);
    const firma = firmaDe('ferchoo');
    expect(firma.length).toBeGreaterThan(5);
    for (const [x, y] of firma) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(FIRMA.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(FIRMA.height);
    }
  });

  it('la línea de abajo, la fecha y el archivo', () => {
    const vecino = { nombre: 'Martín Ñandú', sexo: 'hombre', desde: '2026-09-12' } as const;
    const mrz = lineaMrz(vecino);
    expect(mrz).toHaveLength(MRZ_LARGO);
    expect(mrz).toMatch(/^IDVAR<\d{8}<<MARTIN<NANDU<*$/);
    expect(fechaDni(vecino.desde)).toBe('12.09.2026');
    expect(hoyIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(archivoDni(vecino)).toBe('dni-vice-aires-martin-nandu.png');
  });

  it('lo guardado se valida', () => {
    expect(parseVecino({ nombre: ' ferchoo ', sexo: 'mujer', desde: '2026-09-12' })).toEqual({ nombre: 'ferchoo', sexo: 'mujer', desde: '2026-09-12' });
    expect(parseVecino({ nombre: 'ferchoo', sexo: 'otro', desde: '2026-09-12' })).toBeNull();
    expect(parseVecino({ nombre: 'x', sexo: 'mujer', desde: '2026-09-12' })).toBeNull();
    expect(parseVecino({ nombre: 'ferchoo', sexo: 'mujer', desde: 'ayer' })).toBeNull();
    expect(parseVecino('ferchoo')).toBeNull();
  });
});
