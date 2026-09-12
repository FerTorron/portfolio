import { useEffect, useMemo, useRef, useState } from 'react';
import { readPalette } from '@/game/core/palette';
import type { Personaje } from '@/game/state/store';
import { archivoDni, numeroDeVecino, type Vecino } from '@/game/state/vecino';
import { DNI, dibujarDni, dniComoPng } from './dni-art';

interface Props {
  vecino: Vecino;
  personaje: Personaje;
}

const principal = 'border-2 border-night px-3 py-1 font-display text-sm uppercase shadow-[3px_3px_0_var(--night)]';

/** El carnet en pixel art, agrandado sin suavizado al ancho de su contenedor. */
export function DniCard({ vecino, personaje }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const palette = useMemo(() => readPalette(), []);
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, DNI.width, DNI.height);
    ctx.drawImage(dibujarDni(palette, vecino, personaje), 0, 0);
  }, [palette, vecino, personaje]);
  return (
    <canvas
      ref={canvasRef}
      width={DNI.width}
      height={DNI.height}
      role="img"
      aria-label={`DNI de Vice Aires de ${vecino.nombre}, número ${numeroDeVecino(vecino.nombre, vecino.sexo)}`}
      className="block h-auto w-full [image-rendering:pixelated]"
    />
  );
}

/** Descargar el carnet como imagen y, donde el navegador deja, compartirlo. */
export function DniAcciones({ vecino, personaje }: Props) {
  const palette = useMemo(() => readPalette(), []);
  const [puedeCompartir] = useState(() => {
    try {
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'dni.png', { type: 'image/png' })] });
    } catch {
      return false;
    }
  });
  const png = () => dniComoPng(dibujarDni(palette, vecino, personaje));

  const descargar = async () => {
    const blob = await png();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = archivoDni(vecino);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const compartir = async () => {
    const blob = await png();
    if (!blob) return;
    try {
      await navigator.share({
        files: [new File([blob], archivoDni(vecino), { type: 'image/png' })],
        title: 'Mi DNI de Vice Aires',
        text: `Ya tengo mi DNI de Vice Aires. Sacá el tuyo: ${window.location.origin}/vice-aires`,
      });
    } catch {
      // Se canceló o el navegador no dejó: no pasa nada.
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => void descargar()} className={`${principal} bg-amber text-night`}>
        Descargar
      </button>
      {puedeCompartir && (
        <button type="button" onClick={() => void compartir()} className={`${principal} bg-teal text-cream`}>
          Compartir
        </button>
      )}
    </div>
  );
}
