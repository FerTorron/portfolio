import { createStore } from 'zustand/vanilla';
import type { Ubicacion } from '@/lib/ubicaciones';

/*
 * Estado compartido entre el motor y la UI de React. Solo lo que la UI necesita
 * mostrar: nada que cambie cada frame (la posición del jugador no vive acá).
 */

export interface GameState {
  /** Zona donde está parado el jugador: muestra el prompt. */
  zonaCercana: Ubicacion | null;
  /** Zona con el overlay abierto. Mientras no es null, el jugador no se mueve. */
  zonaAbierta: Ubicacion | null;
  setZonaCercana: (zona: Ubicacion | null) => void;
  abrirZona: (zona: Ubicacion) => void;
  cerrarZona: () => void;
}

export function createGameStore() {
  return createStore<GameState>()((set) => ({
    zonaCercana: null,
    zonaAbierta: null,
    // Devolver el mismo estado evita notificar a los suscriptores: el motor llama
    // a esto en cada frame y React solo se entera cuando la zona cambia.
    setZonaCercana: (zona) => set((state) => (state.zonaCercana === zona ? state : { zonaCercana: zona })),
    abrirZona: (zona) => set((state) => (state.zonaAbierta === zona ? state : { zonaAbierta: zona })),
    cerrarZona: () => set((state) => (state.zonaAbierta === null ? state : { zonaAbierta: null })),
  }));
}

export type GameStore = ReturnType<typeof createGameStore>;
