import { UBICACIONES, type Ubicacion } from './ubicaciones';

/**
 * Cada ubicación del mapa necesita exactamente un lugar en src/content/lugares/.
 * Se valida en build: si falta o sobra uno, el build falla con un mensaje claro.
 */
export function validarLugares(lugares: readonly { id: string; ubicacion: Ubicacion }[]) {
  const errores: string[] = [];
  for (const ubicacion of UBICACIONES) {
    const encontrados = lugares.filter((lugar) => lugar.ubicacion === ubicacion);
    if (encontrados.length === 0) {
      errores.push(`Falta el lugar de la ubicación "${ubicacion}" en src/content/lugares/`);
    } else if (encontrados.length > 1) {
      errores.push(
        `La ubicación "${ubicacion}" tiene ${encontrados.length} lugares: ${encontrados.map((l) => l.id).join(', ')}`,
      );
    }
  }
  if (errores.length > 0) throw new Error(`Lugares inválidos:\n- ${errores.join('\n- ')}`);
}
