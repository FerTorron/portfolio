import { describe, expect, it } from 'vitest';
import { mensajesDeTito } from './mensajes';

const base = { visitadas: 0, lugares: 10, figuritas: 0, totalFiguritas: 12, postales: 0 };

describe('mensajes de Tito', () => {
  it('al llegar hay una bienvenida y las explicaciones', () => {
    expect(mensajesDeTito(base).map((m) => m.id)).toEqual(['hola', 'lugares', 'viajes', 'figuritas']);
  });

  it('con el modo Martín y la primera baja, Tito comenta', () => {
    expect(mensajesDeTito(base).map((m) => m.id)).not.toContain('modo-martin');
    const ids = mensajesDeTito({ ...base, modoMartin: true, bajas: 1 }).map((m) => m.id);
    expect(ids).toContain('modo-martin');
    expect(ids).toContain('primera-baja');
  });

  it('si sacó el DNI, Tito saluda por el nombre', () => {
    expect(mensajesDeTito({ ...base, nombre: 'Ferchoo' })[0]?.texto).toMatch(/^¡Hola, Ferchoo! Soy Tito/);
    expect(mensajesDeTito(base)[0]?.texto).toMatch(/^¡Hola! Soy Tito/);
  });

  it('se desbloquean con el progreso y no se repiten', () => {
    const ids = mensajesDeTito({ ...base, visitadas: 5, figuritas: 1, postales: 2 }).map((m) => m.id);
    expect(ids).toContain('primer-lugar');
    expect(ids).toContain('mitad');
    expect(ids).toContain('primera-figurita');
    expect(ids).toContain('postal');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('al completar todo, los mensajes de avance cambian por los de final', () => {
    const ids = mensajesDeTito({ ...base, visitadas: 10, figuritas: 12 }).map((m) => m.id);
    expect(ids).toContain('todos');
    expect(ids).toContain('album');
    expect(ids).not.toContain('mitad');
    expect(ids).not.toContain('primera-figurita');
  });
});
