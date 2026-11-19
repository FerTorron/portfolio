import type { ProyectoData } from '@/lib/contenido';

interface Props {
  proyecto: ProyectoData;
}

const LINK_LABELS = { sitio: 'Sitio', docs: 'Documentación', repo: 'Código', tienda: 'Google Play' } as const;

export default function ProyectoCard({ proyecto }: Props) {
  const links = (Object.keys(LINK_LABELS) as (keyof typeof LINK_LABELS)[]).flatMap((key) => {
    const href = proyecto.links[key];
    return href ? [{ key, href, label: LINK_LABELS[key] }] : [];
  });

  return (
    <article className="flex flex-col gap-3 border border-line bg-panel p-6 text-cream">
      <header>
        <p className="font-mono text-xs uppercase text-amber">
          {proyecto.rol} · {proyecto.periodo}
        </p>
        <h3 className="font-display text-4xl uppercase">{proyecto.titulo}</h3>
      </header>
      <p className="text-peach">{proyecto.resumen}</p>
      {proyecto.html && (
        // HTML generado en build desde el markdown del repo: contenido propio, no de usuarios.
        <div className="contenido-md" dangerouslySetInnerHTML={{ __html: proyecto.html }} />
      )}
      <ul className="flex flex-wrap gap-2 font-mono text-xs">
        {proyecto.stack.map((tech) => (
          <li key={tech} className="border border-line px-2 py-1">
            {tech}
          </li>
        ))}
      </ul>
      {links.length > 0 && (
        <nav className="flex gap-4 font-mono text-sm">
          {links.map((l) => (
            <a key={l.key} href={l.href} target="_blank" rel="noreferrer" className="text-pink underline">
              {l.label}
            </a>
          ))}
        </nav>
      )}
    </article>
  );
}
