import { describe, expect, it } from 'vitest';
import { STICKERS } from '@/game/world/city/stickers';
import { MAX_POSTALES, createGameStore, type KeyValueStorage } from './store';

class MemoryStorage implements KeyValueStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('teléfono, figuritas y viajes en el store', () => {
  it('el teléfono no se abre encima de otro overlay y lo bloquea mientras está abierto', () => {
    const store = createGameStore(null);
    store.getState().abrirMapa();
    store.getState().abrirTelefono();
    expect(store.getState().telefonoAbierto).toBe(false);
    store.getState().cerrarMapa();
    store.getState().abrirTelefono('radio');
    expect(store.getState()).toMatchObject({ telefonoAbierto: true, appTelefono: 'radio' });
    store.getState().abrirMapa();
    store.getState().abrirZona('lavadero');
    expect(store.getState().mapaAbierto).toBe(false);
    expect(store.getState().zonaAbierta).toBeNull();
    store.getState().abrirTelefono(null);
    expect(store.getState().appTelefono).toBeNull();
    store.getState().cerrarTelefono();
    expect(store.getState().telefonoAbierto).toBe(false);
  });

  it('la llamada del CV suena una sola vez y atenderla abre el teléfono', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    store.getState().recibirLlamada();
    expect(store.getState().llamada).toBe('entrante');
    store.getState().atenderLlamada();
    expect(store.getState()).toMatchObject({ llamada: null, llamadaHecha: true, telefonoAbierto: true, appTelefono: 'llamada' });
    const again = createGameStore(storage);
    again.getState().recibirLlamada();
    expect(again.getState().llamada).toBeNull();
  });

  it('las figuritas se juntan una vez, en el orden del álbum, avisan y se guardan', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    const [a, b] = STICKERS;
    if (!a || !b) return;
    store.getState().agregarFigurita(b.id);
    store.getState().agregarFigurita(a.id);
    store.getState().agregarFigurita(a.id);
    store.getState().agregarFigurita('no-existe');
    expect(store.getState().figuritas).toEqual([a.id, b.id]);
    expect(store.getState().notificacion?.texto).toContain(a.nombre);
    expect(store.getState().notificacion?.clave).toBe(2);
    expect(createGameStore(storage).getState().figuritas).toEqual([a.id, b.id]);
  });

  it('la galería guarda las últimas postales, la más nueva primero', () => {
    const store = createGameStore(null);
    for (let i = 0; i < MAX_POSTALES + 3; i++) store.getState().guardarPostal({ url: `blob:postal-${i}`, nombre: `p${i}.png` });
    const postales = store.getState().postales;
    expect(postales).toHaveLength(MAX_POSTALES);
    expect(postales[0]?.nombre).toBe(`p${MAX_POSTALES + 2}.png`);
  });

  it('un viaje sale de la parada cercana y bloquea el resto hasta terminar', () => {
    const store = createGameStore(null);
    store.getState().abrirViaje();
    expect(store.getState().viajeAbierto).toBe(false);
    store.getState().setTransporteCercano('colectivo-0');
    store.getState().abrirViaje();
    store.getState().viajarA('colectivo-2');
    expect(store.getState()).toMatchObject({ viajeAbierto: false, viaje: { desde: 'colectivo-0', hasta: 'colectivo-2' } });
    store.getState().abrirTelefono();
    expect(store.getState().telefonoAbierto).toBe(false);
    store.getState().terminarViaje();
    expect(store.getState().viaje).toBeNull();
  });

  it('el recorrido rápido pasa por todos los lugares y termina solo', () => {
    const store = createGameStore(null);
    store.getState().abrirTelefono('viajes');
    store.getState().empezarRecorrido();
    expect(store.getState()).toMatchObject({ recorrido: 0, telefonoAbierto: false });
    store.getState().avanzarRecorrido(3);
    store.getState().avanzarRecorrido(3);
    expect(store.getState().recorrido).toBe(2);
    store.getState().avanzarRecorrido(3);
    expect(store.getState().recorrido).toBeNull();
  });

  it('cada mensaje de Tito llega una vez, avisa y queda guardado', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    store.getState().recibirMensaje({ id: 'hola', texto: 'Hola' });
    store.getState().recibirMensaje({ id: 'hola', texto: 'Hola otra vez' });
    store.getState().recibirMensaje({ id: 'lugares', texto: 'Lugares' });
    expect(store.getState().mensajes.map((m) => m.id)).toEqual(['hola', 'lugares']);
    expect(store.getState().notificacion).toMatchObject({ de: 'Tito', texto: 'Lugares', clave: 2 });
    expect(createGameStore(storage).getState().mensajes).toHaveLength(2);
  });

  it('los mensajes leídos se guardan y nunca bajan', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    store.getState().leerMensajes(4);
    store.getState().leerMensajes(2);
    expect(createGameStore(storage).getState().mensajesLeidos).toBe(4);
  });
});
