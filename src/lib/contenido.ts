import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { validarLugares } from './lugares';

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

export type LugarData = CollectionEntry<'lugares'>['data'] & {
  id: string;
  /** Cuerpo en markdown ya renderizado; vacío si el lugar solo muestra fichas. */
  html: string;
};

export type SitioData = CollectionEntry<'sitio'>['data'];
export type Idioma = SitioData['id'];

export interface ContenidoData {
  proyectos: ProyectoData[];
  experiencia: ExperienciaData[];
  lugares: LugarData[];
}

/** Textos de la versión lectura en un idioma (portada, sobre mí, tecnologías, etc.). */
export async function getSitio(idioma: Idioma): Promise<SitioData> {
  const entrada = await getEntry('sitio', idioma);
  if (!entrada) throw new Error(`Falta el idioma "${idioma}" en src/content/sitio.json`);
  return entrada.data;
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export async function getContenido(): Promise<ContenidoData> {
  const [proyectos, experiencia, lugares] = await Promise.all([
    getCollection('proyectos'),
    getCollection('experiencia'),
    getCollection('lugares'),
  ]);

  const lugaresData = lugares
    .map((e) => ({ ...e.data, id: e.id, html: e.rendered?.html ?? '' }))
    .sort((a, b) => a.orden - b.orden);
  validarLugares(lugaresData);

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
    lugares: lugaresData,
  };
}
