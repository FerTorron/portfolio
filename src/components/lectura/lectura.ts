/*
 * Interacción de la versión lectura: el cielo cambia con el scroll, la portada tiene
 * parallax, la barra marca la sección actual y se esconde al bajar, las secciones
 * aparecen al entrar en pantalla, el menú del celular, el cursor propio y el botón de tema. Todo es opcional: sin JS la página se lee completa.
 */

type Tema = 'light' | 'dark';

const CIELOS: Record<Tema, { p: number; top: string; bot: string }[]> = {
  dark: [
    { p: 0, top: '#1E0B3C', bot: '#C94A6B' },
    { p: 0.45, top: '#2A1150', bot: '#9E3070' },
    { p: 0.75, top: '#1B0B2E', bot: '#6B2C8C' },
    { p: 1, top: '#140722', bot: '#38175A' },
  ],
  light: [
    { p: 0, top: '#9EC8EA', bot: '#FFE3C4' },
    { p: 0.45, top: '#B6D3EE', bot: '#FFD2C2' },
    { p: 0.75, top: '#CADFF2', bot: '#F6C9C0' },
    { p: 1, top: '#DCEBF7', bot: '#EBD8CE' },
  ],
};

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mezcla = (a: string, b: string, t: number) => {
  const [ca, cb] = [hex(a), hex(b)];
  return `rgb(${ca.map((v, i) => Math.round(v + ((cb[i] ?? v) - v) * t)).join(',')})`;
};

export function cieloEn(p: number, tema: Tema): [string, string] {
  const tramos = CIELOS[tema];
  for (let i = 1; i < tramos.length; i++) {
    const a = tramos[i - 1];
    const b = tramos[i];
    if (a && b && p <= b.p) {
      const t = (p - a.p) / (b.p - a.p || 1);
      return [mezcla(a.top, b.top, t), mezcla(a.bot, b.bot, t)];
    }
  }
  const ultimo = tramos[tramos.length - 1];
  return ultimo ? [ultimo.top, ultimo.bot] : ['#000', '#000'];
}

const temaActual = (): Tema => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

function guardar(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento (modo privado): el tema dura hasta recargar.
  }
}

export function iniciarLectura() {
  const raiz = document.documentElement;
  raiz.classList.add('l-js');
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const cielo = document.querySelector<HTMLElement>('[data-sky]');
  const topbar = document.querySelector<HTMLElement>('[data-topbar]');
  const pill = document.querySelector<HTMLElement>('[data-navpill]');
  const navs = [...document.querySelectorAll<HTMLAnchorElement>('[data-nav]')];
  const secciones = [...document.querySelectorAll<HTMLElement>('[data-section]')];
  const vinetas = [...document.querySelectorAll<HTMLElement>('[data-vig]')];
  const panel = document.querySelector<HTMLElement>('[data-titlepanel]');
  const portada = document.querySelector<HTMLElement>('#portada');
  const escena = document.querySelector<HTMLElement>('[data-scene]');
  const idiomaBtn = document.querySelector<HTMLAnchorElement>('[data-langbtn]');

  let ultimoY = window.scrollY;
  let pendiente = false;
  let seccionActual = '';

  const actualizar = () => {
    pendiente = false;
    const y = window.scrollY;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.min(1, Math.max(0, y / max));

    if (cielo) {
      const [arriba, abajo] = cieloEn(p, temaActual());
      cielo.style.setProperty('--sky-top', arriba);
      cielo.style.setProperty('--sky-bot', abajo);
    }

    if (!reducir && portada) {
      const r = portada.getBoundingClientRect();
      const prog = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
      for (const v of vinetas) {
        const s = Number(v.dataset.par) || 1;
        v.style.translate = `0 ${(-prog * s * 46).toFixed(1)}px`;
      }
      if (escena) {
        escena.style.opacity = String(Math.max(0, 1 - prog * 0.85));
        escena.style.translate = `0 ${(prog * 60).toFixed(1)}px`;
      }
      if (panel) {
        panel.style.translate = `0 ${(prog * 26).toFixed(1)}px`;
        panel.style.scale = String(1 - prog * 0.05);
      }
    }

    let activa = 0;
    secciones.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      if (r.height > 40 && r.top <= window.innerHeight * 0.4) activa = i;
    });
    if (y < 40) activa = 0;
    const seccion = secciones[activa];
    if (pill) pill.toggleAttribute('data-over-dark', !!seccion?.hasAttribute('data-dark'));
    seccionActual = seccion?.id ?? '';
    for (const a of navs) {
      if (a.getAttribute('href') === `#${seccionActual}`) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }

    if (topbar && !pill?.hasAttribute('data-abierto')) {
      if (y > 160 && y > ultimoY + 4) topbar.setAttribute('data-oculta', '');
      else if (y < 80 || y < ultimoY - 4) topbar.removeAttribute('data-oculta');
    }
    ultimoY = y;
  };

  const pedir = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(actualizar);
  };
  window.addEventListener('scroll', pedir, { passive: true });
  window.addEventListener('resize', pedir);
  actualizar();

  // Menú del celular: abre y cierra la lista de secciones; elegir una lo cierra.
  const menuBtn = document.querySelector<HTMLButtonElement>('[data-menubtn]');
  const cerrarMenu = () => {
    pill?.removeAttribute('data-abierto');
    menuBtn?.setAttribute('aria-expanded', 'false');
  };
  menuBtn?.addEventListener('click', () => {
    const abrir = !pill?.hasAttribute('data-abierto');
    pill?.toggleAttribute('data-abierto', abrir);
    menuBtn.setAttribute('aria-expanded', String(abrir));
  });
  for (const a of navs) a.addEventListener('click', cerrarMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarMenu();
  });

  // Cambiar de idioma conserva la sección en la que estás.
  idiomaBtn?.addEventListener('click', () => {
    const base = idiomaBtn.getAttribute('href')?.split('#')[0] ?? '/';
    idiomaBtn.href = seccionActual && seccionActual !== 'portada' ? `${base}#${seccionActual}` : base;
  });

  // Revelado de las secciones: solo lo que todavía no está en pantalla.
  if (!reducir && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (!e.isIntersecting) continue;
          e.target.removeAttribute('data-oculto');
          io.unobserve(e.target);
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -6% 0px' },
    );
    document.querySelectorAll<HTMLElement>('[data-rev]').forEach((el, i) => {
      if (el.getBoundingClientRect().top > window.innerHeight * 0.9) {
        el.style.setProperty('--rev-d', `${(i % 5) * 60}ms`);
        el.setAttribute('data-oculto', '');
        io.observe(el);
      }
    });

  }

  // Cursor propio, solo con mouse.
  const cursor = document.querySelector<HTMLElement>('[data-cursor]');
  if (cursor && window.matchMedia('(pointer: fine)').matches && !reducir) {
    raiz.classList.add('l-sin-cursor');
    window.addEventListener(
      'mousemove',
      (e) => {
        cursor.style.opacity = '1';
        cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      },
      { passive: true },
    );
    document.documentElement.addEventListener('mouseleave', () => {
      cursor.style.opacity = '0';
    });
    for (const el of document.querySelectorAll('a, button, [data-tech], [data-shot]')) {
      el.addEventListener('mouseenter', () => cursor.setAttribute('data-grande', ''));
      el.addEventListener('mouseleave', () => cursor.removeAttribute('data-grande'));
    }
  }

  // Tema claro u oscuro.
  const temaBtn = document.querySelector<HTMLButtonElement>('[data-themebtn]');
  temaBtn?.addEventListener('click', () => {
    const siguiente: Tema = temaActual() === 'light' ? 'dark' : 'light';
    raiz.dataset.theme = siguiente;
    guardar('va-theme', siguiente);
    temaBtn.setAttribute('data-gira', '');
    window.setTimeout(() => temaBtn.removeAttribute('data-gira'), 520);
    actualizar();
  });
}
