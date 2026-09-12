/** Lugares del mapa de Vice Aires. Cada entrada de contenido vive en uno. */
export const UBICACIONES = [
  'obelisco',
  'torre-reclee',
  'lavadero',
  'palteria',
  'estudio-foto',
  'marquesina',
  'cabina',
  'taller',
  'joyeria',
  'ferreteria',
] as const;

export type Ubicacion = (typeof UBICACIONES)[number];
