import { getCollection, type CollectionEntry } from 'astro:content';

/*
 * Forma serializable del contenido. La consumen tanto la versión lectura como
 * la isla del juego: las fechas viajan como ISO y el markdown ya renderizado.
 */

export type ProyectoData = CollectionEntry<'proyectos'>['data'] & {
  id: string;
  html: string;
};

export type ExperienciaData = Omit<CollectionEntry<'experiencia'>['data'], 'desde' | 'hasta'> & {
  id: string;
  html: string;
  /** ISO `YYYY-MM-DD` */
  desde: string;
  /** ISO `YYYY-MM-DD`, o null si es el trabajo actual */
  hasta: string | null;
};

export interface ContenidoData {
  proyectos: ProyectoData[];
  experiencia: ExperienciaData[];
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export async function getContenido(): Promise<ContenidoData> {
  const [proyectos, experiencia] = await Promise.all([
    getCollection('proyectos'),
    getCollection('experiencia'),
  ]);

  return {
    proyectos: proyectos
      .map((e) => ({ ...e.data, id: e.id, html: e.rendered?.html ?? '' }))
      .sort((a, b) => a.orden - b.orden),
    experiencia: experiencia
      .map((e) => ({
        ...e.data,
        id: e.id,
        html: e.rendered?.html ?? '',
        desde: isoDate(e.data.desde),
        hasta: e.data.hasta ? isoDate(e.data.hasta) : null,
      }))
      .sort((a, b) => a.orden - b.orden),
  };
}
