import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import type { Axis } from '@/game/core/input';
import type { ContenidoData } from '@/lib/contenido';
import type { GameStore } from '@/game/state/store';
import type { DayClock } from '@/game/world/day-clock';
import type { Weather } from '@/game/world/weather';
import type { MinimapData } from '@/game/world/minimap';
import CharacterSelector from './CharacterSelector';
import Clock from './Clock';
import Controls from './Controls';
import DniDialog from './DniDialog';
import { MartinBadge, MartinTint } from './MartinMode';
import Minimap, { type PlayerTracker } from './Minimap';
import Phone from './Phone';
import PhotoMode, { type Postal } from './PhotoMode';
import Prompt from './Prompt';
import RespectBar from './RespectBar';
import TouchControls from './TouchControls';
import TourCard from './TourCard';
import TravelDialog from './TravelDialog';
import TravelScreen from './TravelScreen';
import WorldMap from './WorldMap';
import ZoneOverlay from './ZoneOverlay';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
  minimap: MinimapData | null;
  tracker: PlayerTracker;
  touchAxis: Axis;
  /** Solo si la escena tiene ciclo de día. */
  clock: DayClock | null;
  weather: Weather;
  onInteract: () => void;
  onAttack: () => void;
  onRotate: (direction: 1 | -1) => void;
  onCapture: () => Postal | null;
}

/** Capa HTML sobre el canvas. No intercepta el mouse salvo en sus controles. */
export default function HUD({ store, contenido, minimap, tracker, touchAxis, clock, weather, onInteract, onAttack, onRotate, onCapture }: Props) {
  const modoFoto = useStore(store, (s) => s.modoFoto);
  const telefono = useStore(store, (s) => s.telefonoAbierto);
  const estuvoEnFoto = useRef(false);
  useEffect(() => {
    if (modoFoto) {
      estuvoEnFoto.current = true;
    } else if (estuvoEnFoto.current) {
      // Al salir, el foco vuelve al botón "Foto" (se había desmontado con el HUD).
      estuvoEnFoto.current = false;
      document.querySelector<HTMLButtonElement>('[data-foco="foto"]')?.focus();
    }
  }, [modoFoto]);
  if (modoFoto) {
    // En modo foto no queda nada encima de la imagen salvo la barra.
    return (
      <div className="pointer-events-none absolute inset-0">
        <MartinTint store={store} />
        <PhotoMode store={store} clock={clock} weather={clock ? weather : null} onRotate={onRotate} onCapture={onCapture} />
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-0">
      <MartinTint store={store} />
      {/* Con el teléfono abierto el resto del HUD queda inerte: el foco no se escapa del teléfono. */}
      <div inert={telefono} className="contents">
        <Controls store={store} hasMap={minimap !== null} />
        <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
          <RespectBar store={store} />
          {clock && <Clock clock={clock} weather={weather} />}
        </div>
        {minimap && <Minimap data={minimap} tracker={tracker} store={store} />}
        <TouchControls store={store} axis={touchAxis} onInteract={onInteract} onAttack={onAttack} onRotate={() => onRotate(1)} />
        <MartinBadge store={store} />
        <Prompt store={store} contenido={contenido} />
        <TourCard store={store} contenido={contenido} />
      </div>
      <Phone store={store} contenido={contenido} clock={clock} weather={weather} hasMap={minimap !== null} />
      <ZoneOverlay store={store} contenido={contenido} />
      <CharacterSelector store={store} />
      <DniDialog store={store} />
      {minimap && <WorldMap store={store} data={minimap} contenido={contenido} tracker={tracker} />}
      <TravelDialog store={store} />
      <TravelScreen store={store} />
    </div>
  );
}
