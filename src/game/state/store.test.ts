import { describe, expect, it } from 'vitest';
import { UBICACIONES } from '@/lib/ubicaciones';
import { PERSONAJE_POR_DEFECTO, createGameStore, parsePersonaje, parseVisitadas, type KeyValueStorage } from './store';

class MemoryStorage implements KeyValueStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('store del juego', () => {
  it('abrir un lugar lo cuenta para el Respeto una sola vez', () => {
    const store = createGameStore(null);
    store.getState().abrirZona('lavadero');
    store.getState().cerrarZona();
    store.getState().abrirZona('obelisco');
    store.getState().cerrarZona();
    store.getState().abrirZona('lavadero');
    expect(store.getState().visitadas).toEqual(['obelisco', 'lavadero']);
  });

  it('todos los lugares completan el Respeto', () => {
    const store = createGameStore(null);
    for (const ubicacion of UBICACIONES) {
      store.getState().abrirZona(ubicacion);
      store.getState().cerrarZona();
    }
    expect(store.getState().visitadas).toHaveLength(UBICACIONES.length);
  });

  it('el progreso y el personaje sobreviven a una recarga', () => {
    const storage = new MemoryStorage();
    const first = createGameStore(storage);
    first.getState().abrirZona('cabina');
    first.getState().cerrarZona();
    const elegido = { ...PERSONAJE_POR_DEFECTO, skin: 'sand', shirt: 'teal', hair: 'night', pelo: 'rulos', gorro: 'sombrero' } as const;
    first.getState().setPersonaje(elegido);

    const second = createGameStore(storage);
    expect(second.getState().visitadas).toEqual(['cabina']);
    expect(second.getState().personaje).toEqual(elegido);
    expect(second.getState().zonaAbierta).toBeNull();
  });

  it('descarta lo guardado que no es válido', () => {
    expect(parseVisitadas(['obelisco', 'no-existe', 3, 'obelisco'])).toEqual(['obelisco']);
    expect(parseVisitadas('obelisco')).toEqual([]);
    expect(parsePersonaje({ skin: '#ffffff', shirt: 'teal' })).toEqual({ ...PERSONAJE_POR_DEFECTO, shirt: 'teal' });
    expect(parsePersonaje(null)).toEqual(PERSONAJE_POR_DEFECTO);
    // Lo guardado antes de que hubiera estilos sigue valiendo.
    expect(parsePersonaje({ skin: 'sand', shirt: 'teal', hair: 'night' })).toEqual({ ...PERSONAJE_POR_DEFECTO, skin: 'sand', shirt: 'teal', hair: 'night' });
    expect(parsePersonaje({ pelo: 'mohicano', gorro: 'gorra' })).toEqual({ ...PERSONAJE_POR_DEFECTO, gorro: 'gorra' });

    const storage = new MemoryStorage();
    storage.setItem('vice-aires:visitadas', '{roto');
    expect(createGameStore(storage).getState().visitadas).toEqual([]);
  });

  it('un almacenamiento que falla no rompe el juego', () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('lleno');
      },
    };
    const store = createGameStore(broken);
    store.getState().abrirZona('taller');
    expect(store.getState().visitadas).toEqual(['taller']);
  });

  it('recuerda si el sonido quedó apagado', () => {
    const storage = new MemoryStorage();
    expect(createGameStore(storage).getState().sonido).toBe(true);
    createGameStore(storage).getState().alternarSonido();
    expect(createGameStore(storage).getState().sonido).toBe(false);
  });

  it('el mapa no se abre con otro overlay y los bloquea mientras está abierto', () => {
    const store = createGameStore(null);
    store.getState().abrirZona('obelisco');
    store.getState().abrirMapa();
    expect(store.getState().mapaAbierto).toBe(false);
    store.getState().cerrarZona();

    store.getState().abrirMapa();
    expect(store.getState().mapaAbierto).toBe(true);
    store.getState().abrirZona('taller');
    store.getState().abrirSelector();
    expect(store.getState().zonaAbierta).toBeNull();
    expect(store.getState().selectorAbierto).toBe(false);
    expect(store.getState().visitadas).toEqual(['obelisco']);

    store.getState().setDestino('lavadero');
    store.getState().cerrarMapa();
    expect(store.getState().destino).toBe('lavadero');
  });

  it('el modo foto no se abre con otro overlay y los bloquea mientras está activo', () => {
    const store = createGameStore(null);
    store.getState().abrirMapa();
    store.getState().abrirFoto();
    expect(store.getState().modoFoto).toBe(false);
    store.getState().cerrarMapa();

    store.getState().abrirFoto();
    expect(store.getState().modoFoto).toBe(true);
    store.getState().abrirZona('obelisco');
    store.getState().abrirMapa();
    store.getState().abrirSelector();
    expect(store.getState().zonaAbierta).toBeNull();
    expect(store.getState().mapaAbierto).toBe(false);
    expect(store.getState().selectorAbierto).toBe(false);
    store.getState().cerrarFoto();
    expect(store.getState().modoFoto).toBe(false);
  });

  it('el selector y la ficha de un lugar no se abren a la vez', () => {
    const store = createGameStore(null);
    store.getState().abrirSelector();
    store.getState().abrirZona('obelisco');
    expect(store.getState().zonaAbierta).toBeNull();
    expect(store.getState().visitadas).toEqual([]);

    store.getState().cerrarSelector();
    store.getState().abrirZona('obelisco');
    store.getState().abrirSelector();
    expect(store.getState().selectorAbierto).toBe(false);
  });
});
