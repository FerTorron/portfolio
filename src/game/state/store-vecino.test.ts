import { describe, expect, it } from 'vitest';
import { PERSONAJE_POR_DEFECTO, createGameStore, parsePersonaje, type KeyValueStorage } from './store';
import { avatarDe } from './vecino';

class MemoryStorage implements KeyValueStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('DNI y modo liviano en el store', () => {
  it('sacar el DNI guarda al vecino y le pone el avatar de su nombre', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    store.getState().abrirDni();
    expect(store.getState().dniAbierto).toBe(true);
    store.getState().sacarDni('  Ferchoo ', 'hombre', '2026-09-12');
    expect(store.getState().vecino).toEqual({ nombre: 'Ferchoo', sexo: 'hombre', desde: '2026-09-12' });
    expect(store.getState().personaje).toEqual(avatarDe('ferchoo', 'hombre'));

    const recargado = createGameStore(storage);
    expect(recargado.getState().vecino?.nombre).toBe('Ferchoo');
    expect(recargado.getState().personaje).toEqual(avatarDe('ferchoo', 'hombre'));
  });

  it('el mismo nombre conserva la fecha; otro sexo es otro carnet; un nombre inválido no cambia nada', () => {
    const store = createGameStore(null);
    store.getState().sacarDni('ferchoo', 'mujer', '2026-09-12');
    store.getState().sacarDni('FERCHOO', 'mujer', '2026-10-01');
    expect(store.getState().vecino?.desde).toBe('2026-09-12');
    store.getState().sacarDni('ferchoo', 'hombre', '2026-10-01');
    expect(store.getState().vecino?.desde).toBe('2026-10-01');
    const antes = store.getState().vecino;
    store.getState().sacarDni('x', 'mujer', '2026-10-02');
    expect(store.getState().vecino).toBe(antes);
  });

  it('cerrar la bienvenida sin DNI no la vuelve a abrir sola; con DNI no marca nada', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    store.getState().abrirDni();
    store.getState().cerrarDni();
    expect(store.getState().sinDni).toBe(true);
    expect(createGameStore(storage).getState().sinDni).toBe(true);

    const otro = createGameStore(null);
    otro.getState().abrirDni();
    otro.getState().sacarDni('ferchoo', 'sorpresa', '2026-09-12');
    otro.getState().cerrarDni();
    expect(otro.getState().sinDni).toBe(false);
  });

  it('desde el teléfono o el selector se abre cerrándolos; con el DNI abierto no se abre otra cosa', () => {
    const store = createGameStore(null);
    store.getState().abrirTelefono('dni');
    store.getState().abrirDni();
    expect(store.getState()).toMatchObject({ dniAbierto: true, telefonoAbierto: false, appTelefono: null });
    store.getState().abrirSelector();
    store.getState().abrirMapa();
    store.getState().abrirZona('obelisco');
    store.getState().empezarRecorrido();
    expect(store.getState()).toMatchObject({ selectorAbierto: false, mapaAbierto: false, zonaAbierta: null, recorrido: null });

    store.getState().cerrarDni();
    store.getState().abrirSelector();
    store.getState().abrirDni();
    expect(store.getState()).toMatchObject({ dniAbierto: true, selectorAbierto: false });
  });

  it('anteojos, barba y pestañas se guardan; lo guardado sin ellos sigue valiendo', () => {
    expect(parsePersonaje({ skin: 'sand', pelo: 'rulos' })).toEqual({ ...PERSONAJE_POR_DEFECTO, skin: 'sand', pelo: 'rulos' });
    expect(parsePersonaje({ anteojos: 'sol', barba: 'bigote', cara: 'pestanas' })).toEqual({ ...PERSONAJE_POR_DEFECTO, anteojos: 'sol', barba: 'bigote', cara: 'pestanas' });
    expect(parsePersonaje({ anteojos: 'monoculo' })).toEqual(PERSONAJE_POR_DEFECTO);
  });

  it('el modo liviano se prende solo si nadie lo eligió, y lo elegido se guarda', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    expect(store.getState()).toMatchObject({ liviano: false, livianoElegido: null });
    store.getState().livianoPorLentitud();
    expect(store.getState().liviano).toBe(true);
    expect(store.getState().notificacion?.de).toBe('Vice Aires');
    // Prendido solo no se guarda: la próxima visita vuelve a medir.
    expect(createGameStore(storage).getState()).toMatchObject({ liviano: false, livianoElegido: null });

    store.getState().alternarLiviano();
    expect(store.getState()).toMatchObject({ liviano: false, livianoElegido: false });
    store.getState().livianoPorLentitud();
    expect(store.getState().liviano).toBe(false);
    expect(createGameStore(storage).getState()).toMatchObject({ liviano: false, livianoElegido: false });

    store.getState().alternarLiviano();
    expect(createGameStore(storage).getState()).toMatchObject({ liviano: true, livianoElegido: true });
  });
});
