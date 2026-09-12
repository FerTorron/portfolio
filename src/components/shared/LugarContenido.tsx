import type { ContenidoData } from '@/lib/contenido';
import { CV_URL } from '@/lib/perfil';
import type { Ubicacion } from '@/lib/ubicaciones';
import ExperienciaCard from './ExperienciaCard';
import ProyectoCard from './ProyectoCard';

interface Props {
  ubicacion: Ubicacion;
  contenido: ContenidoData;
  /** id del título, para `aria-labelledby` de un diálogo. */
  titleId?: string;
}

/** Todo lo que corresponde a una ubicación: encabezado, texto, experiencia y proyectos. */
export default function LugarContenido({ ubicacion, contenido, titleId }: Props) {
  const lugar = contenido.lugares.find((l) => l.ubicacion === ubicacion);
  if (!lugar) return null;
  const experiencias = contenido.experiencia.filter((e) => e.ubicacion === ubicacion);
  const proyectos = contenido.proyectos.filter((p) => p.ubicacion === ubicacion);

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        {/* La sección va dentro del título: al enfocarlo, un lector de pantalla la anuncia. */}
        <h2 id={titleId} tabIndex={-1} className="flex flex-col gap-2 outline-none">
          <span className="font-mono text-xs uppercase tracking-widest text-coral">{lugar.seccion}</span>
          <span className="font-display text-5xl uppercase leading-none">{lugar.nombre}</span>
        </h2>
        <p className="text-lg">{lugar.bajada}</p>
      </header>

      {lugar.html && (
        // HTML generado en build desde el markdown del repo: contenido propio, no de usuarios.
        <div className="contenido-md" dangerouslySetInnerHTML={{ __html: lugar.html }} />
      )}

      {experiencias.length > 0 && (
        <div className="flex flex-col gap-4">
          {experiencias.map((e) => (
            <ExperienciaCard key={e.id} experiencia={e} />
          ))}
        </div>
      )}

      {proyectos.length > 0 && (
        <div className="flex flex-col gap-4">
          {proyectos.map((p) => (
            <ProyectoCard key={p.id} proyecto={p} />
          ))}
        </div>
      )}

      {/* El CV se consigue en el Obelisco, sin tener que recorrer toda la ciudad. */}
      {ubicacion === 'obelisco' && CV_URL && (
        <a
          href={CV_URL}
          // Un PDF propio se descarga; un link externo (Drive) se abre en otra pestaña.
          {...(/^https?:/.test(CV_URL) ? { target: '_blank', rel: 'noopener noreferrer' } : { download: '' })}
          className="self-start border-2 border-night bg-amber px-4 py-2 font-display text-xl uppercase text-night shadow-[3px_3px_0_var(--night)]"
        >
          Descargar CV
        </a>
      )}

      {lugar.links.length > 0 && (
        <ul className="flex flex-wrap gap-4 font-mono text-sm">
          {lugar.links.map((link) => (
            <li key={link.url}>
              <a
                href={link.url}
                // Pestaña nueva solo para la web: un mailto: abriría una pestaña en blanco.
                {...(/^https?:/.test(link.url) ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="underline decoration-pink decoration-2 underline-offset-4"
              >
                {link.etiqueta}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
