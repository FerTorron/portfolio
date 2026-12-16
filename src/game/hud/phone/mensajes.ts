/*
 * Los mensajes de Tito en el teléfono: una guía que se va desbloqueando mientras se juega.
 * Son del juego, no del portfolio (nada de recomendaciones inventadas). Lógica pura,
 * testeada en mensajes.test.ts.
 */

export interface EstadoMensajes {
  visitadas: number;
  lugares: number;
  figuritas: number;
  totalFiguritas: number;
  postales: number;
  /** Canjeó el código de Martín. */
  modoMartin?: boolean;
  /** Gente que bajó con el modo Martín. */
  bajas?: number;
  /** El nombre del DNI, si lo sacó: Tito saluda con él. */
  nombre?: string | null;
}

export interface Mensaje {
  id: string;
  texto: string;
}

/** Los de bienvenida llegan de a uno, espaciados; los que desbloquea el progreso, enseguida. */
export const INTRO_IDS: ReadonlySet<string> = new Set(['hola', 'lugares', 'viajes', 'figuritas']);

export function mensajesDeTito(e: EstadoMensajes): Mensaje[] {
  const mensajes: Mensaje[] = [
    { id: 'hola', texto: `¡Hola${e.nombre ? `, ${e.nombre}` : ''}! Soy Tito. Te guardé mi número por si te perdés.` },
    { id: 'lugares', texto: 'Cada círculo con flecha es una parte del portfolio de Fer. Parate encima y tocá E.' },
    { id: 'viajes', texto: '¿Apurado? En las paradas del colectivo está el Recorrido rápido: te paseo por todos los lugares.' },
    { id: 'figuritas', texto: 'Escondí figuritas por la ciudad. Pasá por encima y se pegan solas en el álbum.' },
  ];
  if (e.modoMartin) {
    mensajes.push({ id: 'modo-martin', texto: '¿Modo Martín? ¿Quién te pasó el código? Bueno... a mí no me tires, que soy el guía.' });
  }
  if ((e.bajas ?? 0) >= 1) {
    mensajes.push({ id: 'primera-baja', texto: 'Tranqui: en Vice Aires la gente vuelve a aparecer. Pero cuando termines, apagá el modo, ¿sí?' });
  }
  if (e.visitadas >= 1 && e.visitadas < e.lugares) {
    mensajes.push({ id: 'primer-lugar', texto: `¡Bien ahí! Ya conociste tu primer lugar. Te quedan ${e.lugares - e.visitadas}.` });
  }
  if (e.visitadas * 2 >= e.lugares && e.visitadas < e.lugares) {
    mensajes.push({ id: 'mitad', texto: 'Vas por la mitad. El subte del Obelisco te deja en la costanera o en el sur en un toque.' });
  }
  if (e.visitadas >= e.lugares && e.lugares > 0) {
    mensajes.push({ id: 'todos', texto: '¡Recorriste toda la ciudad! Los contactos de Fer están en la cabina de la costanera.' });
  }
  if (e.figuritas >= 1 && e.figuritas < e.totalFiguritas) {
    mensajes.push({ id: 'primera-figurita', texto: `¡Tu primera figurita! Te faltan ${e.totalFiguritas - e.figuritas} para llenar el álbum.` });
  }
  if (e.figuritas >= e.totalFiguritas && e.totalFiguritas > 0) {
    mensajes.push({ id: 'album', texto: '¡Álbum completo! Ni en el Mundial se llenaba tan rápido.' });
  }
  if (e.postales >= 1) {
    mensajes.push({ id: 'postal', texto: 'Linda postal. Te quedó guardada en la Galería del teléfono.' });
  }
  return mensajes;
}
