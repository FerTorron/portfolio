/*
 * Emisoras reales de Buenos Aires para la radio del juego. El audio sale en vivo de los
 * servidores de cada emisora: no se descarga ni se aloja nada. Si un link deja de andar,
 * radio.ts busca el actual en Radio Browser (directorio libre de radios) con el `uuid`.
 * Todas por HTTPS: el sitio es HTTPS y un stream http no se reproduciría.
 */

export interface RadioStation {
  nombre: string;
  dial: string;
  url: string;
  /** Id de la emisora en radio-browser.info. */
  uuid: string;
}

export const RADIO_STATIONS: readonly RadioStation[] = [
  {
    nombre: 'La 100',
    dial: '99.9',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM999_56.mp3',
    uuid: '7b03996e-6ea0-4db5-8168-ddd1463faec2',
  },
  {
    nombre: 'Aspen',
    dial: '102.3',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/ASPEN.mp3',
    uuid: '4285a122-9c78-417e-879e-5440c0482c56',
  },
  {
    nombre: 'Metro',
    dial: '95.1',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/METRO.mp3',
    uuid: '4ff249e9-131b-4fae-88f0-d93c744240ee',
  },
  {
    nombre: 'Rock & Pop',
    dial: '95.9',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/ROCKANDPOPAAC.aac',
    uuid: 'bcb3b03a-f0ec-4ceb-b22f-922138858800',
  },
  {
    nombre: 'Nacional Rock',
    dial: '93.7',
    url: 'https://sa.mp3.icecast.magma.edge-access.net/sc_rad39',
    uuid: '96108969-0601-11e8-ae97-52543be04c81',
  },
];

/** El dial en orden: apagada, cada emisora y de vuelta apagada. */
export function nextStation(current: number | null): number | null {
  if (current === null) return RADIO_STATIONS.length > 0 ? 0 : null;
  return current + 1 < RADIO_STATIONS.length ? current + 1 : null;
}

export const stationLabel = (station: RadioStation) => `${station.nombre} ${station.dial}`;
