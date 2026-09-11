import type { ContenidoData } from '@/lib/contenido';
import type { GameStore } from '@/game/state/store';
import Prompt from './Prompt';
import ZoneOverlay from './ZoneOverlay';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
}

/** Capa HTML sobre el canvas. No intercepta el mouse salvo en sus controles. */
export default function HUD({ store, contenido }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <Prompt store={store} contenido={contenido} />
      <ZoneOverlay store={store} contenido={contenido} />
    </div>
  );
}
