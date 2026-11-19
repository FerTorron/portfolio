import type { ExperienciaData } from '@/lib/contenido';

interface Props {
  experiencia: ExperienciaData;
}

// Las fechas son días calendario: se formatean en UTC para que no corran un día
// (y un mes) en zonas horarias negativas como la de Argentina.
const formatoMes = new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric', timeZone: 'UTC' });

const mes = (iso: string) => formatoMes.format(new Date(iso));

export default function ExperienciaCard({ experiencia }: Props) {
  const periodo = `${mes(experiencia.desde)} – ${experiencia.hasta ? mes(experiencia.hasta) : 'actualidad'}`;

  return (
    <article className="flex flex-col gap-3 border border-line bg-panel p-6 text-cream">
      <header>
        <p className="font-mono text-xs uppercase text-amber">
          {periodo} · {experiencia.lugar}
        </p>
        <h3 className="font-display text-4xl uppercase">{experiencia.empresa}</h3>
        <p className="text-peach">{experiencia.rol}</p>
      </header>
      <p>{experiencia.resumen}</p>
      {experiencia.logros.length > 0 && (
        <ul className="contenido-md">
          {experiencia.logros.map((logro) => (
            <li key={logro}>{logro}</li>
          ))}
        </ul>
      )}
      {experiencia.html && (
        // HTML generado en build desde el markdown del repo: contenido propio, no de usuarios.
        <div className="contenido-md" dangerouslySetInnerHTML={{ __html: experiencia.html }} />
      )}
      {experiencia.stack.length > 0 && (
        <ul className="flex flex-wrap gap-2 font-mono text-xs">
          {experiencia.stack.map((tech) => (
            <li key={tech} className="border border-line px-2 py-1">
              {tech}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
