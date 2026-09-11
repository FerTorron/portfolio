import type { Axis } from '@/game/core/input';
import type { ContenidoData } from '@/lib/contenido';
import type { GameStore } from '@/game/state/store';
import type { MinimapData } from '@/game/world/minimap';
import CharacterSelector from './CharacterSelector';
import Controls from './Controls';
import Minimap, { type PlayerTracker } from './Minimap';
import Prompt from './Prompt';
import RespectBar from './RespectBar';
import TouchControls from './TouchControls';
import WorldMap from './WorldMap';
import ZoneOverlay from './ZoneOverlay';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
  minimap: MinimapData | null;
  tracker: PlayerTracker;
  touchAxis: Axis;
  onInteract: () => void;
  onRotate: (direction: 1 | -1) => void;
}

/** Capa HTML sobre el canvas. No intercepta el mouse salvo en sus controles. */
export default function HUD({ store, contenido, minimap, tracker, touchAxis, onInteract, onRotate }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <Controls store={store} hasMap={minimap !== null} onRotate={onRotate} />
      <RespectBar store={store} />
      {minimap && <Minimap data={minimap} tracker={tracker} store={store} />}
      <TouchControls axis={touchAxis} onInteract={onInteract} onRotate={() => onRotate(1)} />
      <Prompt store={store} contenido={contenido} />
      <ZoneOverlay store={store} contenido={contenido} />
      <CharacterSelector store={store} />
      {minimap && <WorldMap store={store} data={minimap} contenido={contenido} tracker={tracker} />}
    </div>
  );
}
