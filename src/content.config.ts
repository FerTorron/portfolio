import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { UBICACIONES } from '@/lib/ubicaciones';

const ubicacion = z.enum(UBICACIONES);
// z.url() acepta cualquier protocolo, incluso javascript:. Solo se permiten estos.
const webUrl = z.url({ protocol: /^https?$/ });
const linkUrl = z.url({ protocol: /^(https?|mailto)$/ });

const proyectos = defineCollection({
  loader: glob({ base: './src/content/proyectos', pattern: '**/*.md' }),
  schema: z.object({
    titulo: z.string().min(1),
    resumen: z.string().min(1).max(200),
    rol: z.string().min(1),
    anio: z.number().int().min(2000).max(2100),
    estado: z.enum(['activo', 'en-desarrollo', 'archivado']),
    stack: z.array(z.string().min(1)).min(1),
    links: z
      .object({
        sitio: webUrl.optional(),
        repo: webUrl.optional(),
        tienda: webUrl.optional(),
      })
      .default({}),
    ubicacion,
    orden: z.number().int(),
  }),
});

const experiencia = defineCollection({
  loader: glob({ base: './src/content/experiencia', pattern: '**/*.md' }),
  schema: z
    .object({
      empresa: z.string().min(1),
      rol: z.string().min(1),
      desde: z.coerce.date(),
      // null = actualidad
      hasta: z.coerce.date().nullable(),
      resumen: z.string().min(1).max(200),
      stack: z.array(z.string().min(1)).default([]),
      ubicacion,
      orden: z.number().int(),
    })
    .refine((e) => e.hasta === null || e.hasta >= e.desde, {
      message: '`hasta` no puede ser anterior a `desde`',
      path: ['hasta'],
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
    nombre: z.string().min(1),
    seccion: z.string().min(1),
    /** Verbo del prompt: "Entrar", "Leer la placa", "Llamar". */
    accion: z.string().min(1).default('Entrar'),
    bajada: z.string().min(1).max(200),
    links: z.array(z.object({ etiqueta: z.string().min(1), url: linkUrl })).default([]),
    orden: z.number().int(),
  }),
});

export const collections = { proyectos, experiencia, lugares };
