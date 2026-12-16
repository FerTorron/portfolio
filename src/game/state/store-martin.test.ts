import { describe, expect, it } from 'vitest';
import { createGameStore, type KeyValueStorage } from './store';

class MemoryStorage implements KeyValueStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('código de Martín', () => {
  it('sin el código no hay modo; con el código se prende y queda desbloqueado', () => {
    const storage = new MemoryStorage();
    const store = createGameStore(storage);
    store.getState().alternarModoMartin();
    expect(store.getState().modoMartin).toBe(false);
    expect(store.getState().canjearCodigo('tito')).toBe('invalido');
    expect(store.getState().modoMartin).toBe(false);
    expect(store.getState().canjearCodigo('Martín')).toBe('ok');
    expect(store.getState().modoMartin).toBe(true);
    expect(store.getState().canjearCodigo('MARTIN')).toBe('repetido');
    expect(store.getState().codigos).toEqual(['martin']);

    // En la próxima visita queda desbloqueado pero arranca apagado.
    const again = createGameStore(storage);
    expect(again.getState().codigos).toEqual(['martin']);
    expect(again.getState().modoMartin).toBe(false);
    again.getState().alternarModoMartin();
    expect(again.getState().modoMartin).toBe(true);
  });

  it('las armas se eligen y rotan, y las bajas se suman', () => {
    const store = createGameStore(null);
    store.getState().elegirArma('bazuca');
    store.getState().cambiarArma();
    expect(store.getState().arma).toBe('puno');
    store.getState().sumarBajas(3);
    store.getState().sumarBajas(0);
    expect(store.getState().bajas).toBe(3);
  });

  it('lo guardado a mano que no es un código no desbloquea nada', () => {
    const storage = new MemoryStorage();
    storage.setItem('vice-aires:codigos', JSON.stringify(['admin', 'martin', 'MARTÍN']));
    expect(createGameStore(storage).getState().codigos).toEqual(['martin']);
  });
});
