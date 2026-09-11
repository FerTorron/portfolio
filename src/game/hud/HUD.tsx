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
import ZoneOverlay from './ZoneOverlay';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
  minimap: MinimapData | null;
  tracker: PlayerTracker;
  touchAxis: Axis;
  onInteract: () => void;
}

/** Capa HTML sobre el canvas. No intercepta el mouse salvo en sus controles. */
export default function HUD({ store, contenido, minimap, tracker, touchAxis, onInteract }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <Controls store={store} />
      <RespectBar store={store} />
      {minimap && <Minimap data={minimap} tracker={tracker} store={store} />}
      <TouchControls axis={touchAxis} onInteract={onInteract} />
      <Prompt store={store} contenido={contenido} />
      <ZoneOverlay store={store} contenido={contenido} />
      <CharacterSelector store={store} />
    </div>
  );
}
