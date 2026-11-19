import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { UBICACIONES } from '@/lib/ubicaciones';

const ubicacion = z.enum(UBICACIONES);
// z.url() acepta cualquier protocolo, incluso javascript:. Solo se permiten estos.
const webUrl = z.url({ protocol: /^https?$/ });
const linkUrl = z.url({ protocol: /^(https?|mailto)$/ });
const texto = z.string().min(1);

/*
 * El contenido está en español (lo usan el juego y la versión lectura). Los campos
 * `en` son la traducción que muestra solo la versión lectura en /en.
 */

const proyectos = defineCollection({
  loader: glob({ base: './src/content/proyectos', pattern: '**/*.md' }),
  schema: ({ image }) =>
    z.object({
      titulo: texto,
      resumen: z.string().min(1).max(220),
      rol: texto,
      anio: z.number().int().min(2000).max(2100),
      /** Texto libre del período, como se lee en el CV: "abr 2026 – hoy". */
      periodo: texto,
      estado: z.enum(['activo', 'listo', 'en-desarrollo', 'archivado']),
      /** Cómo se presenta en la versión lectura. */
      tipo: z.enum(['trabajo', 'propio', 'cliente']),
      /** Destacado: fila grande con captura; si no, tarjeta chica. */
      destacado: z.boolean().default(false),
      stack: z.array(texto).min(1),
      links: z
        .object({
          sitio: webUrl.optional(),
          docs: webUrl.optional(),
          repo: webUrl.optional(),
          tienda: webUrl.optional(),
        })
        .default({}),
      /** Captura, relativa al archivo (por ejemplo `./capturas/reclee.png`). */
      imagen: image().optional(),
      /** Lugar del mapa donde aparece. */
      ubicacion,
      orden: z.number().int(),
      en: z.object({ resumen: z.string().min(1).max(220), rol: texto, periodo: texto }),
    }),
});

const experiencia = defineCollection({
  loader: glob({ base: './src/content/experiencia', pattern: '**/*.md' }),
  schema: z
    .object({
      empresa: texto,
      rol: texto,
      desde: z.coerce.date(),
      // null = actualidad
      hasta: z.coerce.date().nullable(),
      /** "Estados Unidos · Remoto" */
      lugar: texto,
      resumen: z.string().min(1).max(220),
      logros: z.array(texto).default([]),
      stack: z.array(texto).default([]),
      ubicacion,
      orden: z.number().int(),
      en: z.object({
        empresa: texto.optional(),
        rol: texto,
        lugar: texto,
        resumen: z.string().min(1).max(220),
        logros: z.array(texto).default([]),
      }),
    })
    .refine((e) => e.hasta === null || e.hasta >= e.desde, {
      message: '`hasta` no puede ser anterior a `desde`',
      path: ['hasta'],
    })
    .refine((e) => e.logros.length === e.en.logros.length, {
      message: '`logros` y `en.logros` tienen que tener la misma cantidad',
      path: ['en', 'logros'],
    }),
});

/**
 * Un lugar por ubicación del mapa: cómo se llama en Vice Aires, qué sección del
 * portfolio es y, para los lugares de texto (bio, contacto, flujo con IA), el
 * cuerpo en markdown. Que haya exactamente uno por ubicación se valida en
 * src/lib/lugares.ts.
 */
const lugares = defineCollection({
  loader: glob({ base: './src/content/lugares', pattern: '**/*.md' }),
  schema: z.object({
    ubicacion,
    nombre: texto,
    seccion: texto,
    /** Verbo del prompt: "Entrar", "Leer la placa", "Llamar". */
    accion: texto.default('Entrar'),
    bajada: z.string().min(1).max(200),
    links: z.array(z.object({ etiqueta: texto, url: linkUrl })).default([]),
    orden: z.number().int(),
  }),
});

/*
 * Textos de la versión lectura que no son proyectos ni experiencia: portada, sobre mí,
 * tecnologías, cómo trabajo, idiomas, Vice Aires y contacto. Un archivo por idioma.
 */
const tecnologia = z.object({ nombre: texto, icono: texto.optional() });

const sitio = defineCollection({
  loader: file('./src/content/sitio.json'),
  schema: ({ image }) =>
    z.object({
      id: z.enum(['es', 'en']),
      meta: z.object({ titulo: texto, descripcion: texto }),
      nav: z.object({
        sobreMi: texto,
        tecnologias: texto,
        proyectos: texto,
        experiencia: texto,
        comoTrabajo: texto,
        viceAires: texto,
        contacto: texto,
        tema: texto,
        idioma: texto,
      }),
      portada: z.object({
        rol: texto,
        bajada: texto,
        ubicacion: texto,
        verPortfolio: texto,
        jugar: texto,
        /** Etiquetas de las viñetas: protagonista, obelisco, colectivo, semáforo, hora dorada, taxi. */
        vinetas: z.record(z.string(), texto),
      }),
      sobreMi: z.object({
        titulo: texto,
        destacado: texto,
        parrafos: z.array(texto).min(1),
        datos: z.array(z.object({ clave: texto, valor: texto })),
        foto: texto,
        contacto: texto,
      }),
      /** Imágenes de la versión lectura, relativas a sitio.json (por ejemplo `./capturas/foto.jpg`). */
      foto: image().optional(),
      capturaJuego: image().optional(),
      tecnologias: z.object({
        titulo: texto,
        bajada: texto,
        grupos: z.array(z.object({ nombre: texto, items: z.array(tecnologia).min(1) })),
      }),
      proyectos: z.object({
        titulo: texto,
        bajada: texto,
        tipos: z.object({ trabajo: texto, propio: texto, cliente: texto }),
        links: z.object({ sitio: texto, docs: texto, repo: texto, tienda: texto }),
        captura: texto,
        sinLink: texto,
      }),
      experiencia: z.object({
        titulo: texto,
        hoy: texto,
        formacion: z.object({ titulo: texto, detalle: texto, periodo: texto }),
      }),
      comoTrabajo: z.object({
        titulo: texto,
        bajada: texto,
        pasos: z.array(z.object({ titulo: texto, texto })).min(1),
      }),
      idiomas: z.object({
        titulo: texto,
        lista: z.array(z.object({ idioma: texto, nivel: texto, porcentaje: z.number().min(0).max(100) })),
      }),
      viceAires: z.object({ kicker: texto, titulo: texto, texto, captura: texto, entrar: texto, nota: texto }),
      contacto: z.object({ titulo: texto, cv: texto, abierto: texto, pie: texto }),
    }),
});

export const collections = { proyectos, experiencia, lugares, sitio };
