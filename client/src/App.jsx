import { useEffect, useRef, useState } from 'react';
import { GameAdRail } from './components/AdSlot';
import AnnouncementBar from './components/AnnouncementBar';
import { track } from './lib/analytics';
import { sendVisit, setPresence } from './lib/api';
import Station from './components/Station';
import { local, session } from './lib/storage';
import { useRoom } from './lib/useRoom';
import Home from './screens/Home';
import Lobby from './screens/Lobby';
import MultiGame from './screens/MultiGame';
import { MultiResults } from './screens/Results';
import SoloGame, { WaitingTrain } from './screens/SoloGame';

const initialCode = new URLSearchParams(location.search).get('sala')?.toUpperCase().slice(0, 4) ?? '';

export default function App() {
  const [name, setNameState] = useState(() => local.get('linean:name', ''));
  const [soloRun, setSoloRun] = useState(0); // 0 = no está jugando solo; cada número = una partida nueva
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const mp = useRoom();

  const setName = (v) => {
    setNameState(v);
    local.set('linean:name', v);
  };

  useEffect(sendVisit, []); // estadísticas propias (panel /admin/estadisticas)

  // Para el "Ahora mismo" del panel: en qué pantalla está cada pestaña abierta.
  const presenceScreen = soloRun > 0 ? 'solo' : mp.room ? (mp.room.state === 'lobby' ? 'sala' : 'partida') : 'inicio';
  useEffect(() => setPresence(presenceScreen), [presenceScreen]);

  // Una vez dentro de la sala, sacamos ?sala= de la URL
  useEffect(() => {
    if (mp.room && location.search) history.replaceState(null, '', location.pathname);
  }, [mp.room]);

  // Link de invitación (?sala=ABCD): entra directo a la sala de espera, con el nombre guardado
  // o, si no hay, como "Invitado N". Si la sala no existe, queda el inicio con el código cargado.
  const autoJoined = useRef(false);
  useEffect(() => {
    if (autoJoined.current || initialCode.length !== 4) return;
    autoJoined.current = true;
    if (session.get('linean:room')?.code === initialCode) return; // ya estaba adentro: reconecta solo
    enter(() => mp.join(initialCode, name.trim()), 'link');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // via: 'crear' | 'codigo' | 'link' (para las estadísticas)
  async function enter(action, via) {
    setBusy(true);
    setError(null);
    const res = await action();
    setBusy(false);
    if (!res?.ok) setError(res?.error ?? 'No se pudo conectar.');
    else track(via === 'crear' ? 'sala_creada' : 'sala_unido', via === 'crear' ? {} : { via });
  }

  const startSolo = (n) => {
    track('partida_solo', { repite: n > 1 ? 'si' : 'no' });
    setSoloRun(n);
  };

  let screen;
  let wide = false;
  if (soloRun > 0) {
    screen = <SoloGame key={soloRun} onRetry={() => startSolo(soloRun + 1)} onExit={() => setSoloRun(0)} />;
  } else if (mp.room) {
    const { room } = mp;
    if (room.state === 'lobby') {
      screen = (
        <Lobby
          room={room}
          meId={mp.playerId}
          onStart={mp.start}
          onCategories={mp.setCategories}
          onLeave={mp.leave}
          onRename={async (newName) => {
            const res = await mp.rename(newName);
            if (res?.ok) setName(newName); // queda guardado para la próxima
            return res;
          }}
          connected={mp.connected}
        />
      );
    } else if (room.state === 'finished' && mp.final) {
      screen = <MultiResults ranking={mp.final.ranking} rounds={mp.final.rounds} meId={mp.playerId} isHost={room.hostId === mp.playerId} onRestart={mp.restart} onLeave={mp.leave} />;
    } else if (mp.round) {
      screen = <MultiGame room={room} round={mp.round} reveal={mp.reveal} meId={mp.playerId} onSubmit={mp.submit} onLeave={mp.leave} connected={mp.connected} />;
    } else {
      screen = <WaitingTrain />;
    }
  } else {
    wide = true;
    screen = (
      <Home
        name={name}
        setName={setName}
        initialCode={initialCode}
        busy={busy}
        error={error}
        onSolo={() => startSolo(1)}
        onCreate={() => enter(() => mp.create(name.trim()), 'crear')}
        onJoin={(code) => enter(() => mp.join(code, name.trim()), 'codigo')}
      />
    );
  }

  return (
    <>
      <Station wide={wide}>
        <AnnouncementBar showNews={wide} />
        {screen}
      </Station>
      {/* Lateral de publicidad en pantallas de juego (solo escritorio ancho). Queda montado
          mientras se juega, así no se recarga en cada estación. */}
      {!wide && <GameAdRail />}
    </>
  );
}
