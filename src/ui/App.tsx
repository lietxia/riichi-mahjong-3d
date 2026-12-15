import { useEffect, useState } from 'react';
import { resolveDiscardAction } from '../core/legal';
import * as controller from '../game/controller';
import { useGameStore } from '../game/store';
import { CenterPanel } from './CenterPanel';
import { ResultOverlay } from './ResultOverlay';
import { SeatPanel } from './SeatPanel';
import { Table3D } from './Table3D';
import { Table3DHud } from './Table3DHud';

const SPEED_OPTIONS = [
  { value: 150, label: '快' },
  { value: 300, label: '标准' },
  { value: 600, label: '慢' },
];

type ViewMode = '3d' | '2d';

function initialViewMode(): ViewMode {
  if (import.meta.env.MODE === 'test') return '2d';
  return typeof WebGL2RenderingContext !== 'undefined' ? '3d' : '2d';
}

export function App() {
  const view = useGameStore((state) => state.view);
  const prompt = useGameStore((state) => state.prompt);
  const roundResult = useGameStore((state) => state.roundResult);
  const finalSummary = useGameStore((state) => state.finalSummary);
  const gameLength = useGameStore((state) => state.gameLength);
  const dwellMs = useGameStore((state) => state.dwellMs);
  const seed = useGameStore((state) => state.seed);
  const error = useGameStore((state) => state.error);
  const setGameLength = useGameStore((state) => state.setGameLength);
  const setError = useGameStore((state) => state.setError);

  const [riichiMode, setRiichiMode] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);
  const [backend, setBackend] = useState<'WebGPU' | 'WebGL2' | null>(null);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [sceneKey, setSceneKey] = useState(0);
  const [resetToken, setResetToken] = useState(0);

  useEffect(() => {
    setRiichiMode(false);
  }, [prompt]);

  const switchMode = (mode: ViewMode) => {
    setViewMode(mode);
    if (mode === '3d') {
      setSceneError(null);
      setBackend(null);
    }
  };

  const retry3D = () => {
    setSceneError(null);
    setBackend(null);
    setSceneKey((value) => value + 1);
  };

  const handleNewGame = () => {
    setRiichiMode(false);
    controller.startNewGame({ length: gameLength, dwellMs });
  };

  const canPlayTile = (code: string, isDrawn: boolean): boolean =>
    resolveDiscardAction(prompt, riichiMode, code, isDrawn) !== null;

  const handleTileClick = (code: string, isDrawn: boolean) => {
    const action = resolveDiscardAction(prompt, riichiMode, code, isDrawn);
    if (!action) return;
    setRiichiMode(false);
    controller.discard(action);
  };

  const act = (fn: () => void) => () => {
    setRiichiMode(false);
    fn();
  };

  const handleGang = (meld: string) => {
    setRiichiMode(false);
    controller.declareGang(meld);
  };

  const handleCallMeld = (meld: string) => {
    setRiichiMode(false);
    controller.callMeld(meld);
  };

  const actionBarProps = {
    prompt,
    riichiMode,
    onToggleRiichi: () => setRiichiMode((value) => !value),
    onTsumo: act(controller.declareTsumo),
    onRon: act(controller.declareRon),
    onNineTerminals: act(controller.declareNineTerminals),
    onPass: act(controller.pass),
    onGang: handleGang,
    onChi: handleCallMeld,
    onPon: handleCallMeld,
    onKan: handleCallMeld,
    error,
    onDismissError: () => setError(null),
  };

  const players = view?.players ?? [];
  const [me, right, top, left] = players;
  const isReady = !!view && !!me && !!right && !!top && !!left;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__brand">
          <h1>
            立直麻将 <span>{viewMode === '3d' ? '3D 自动麻将桌' : '2D 测试台'}</span>
          </h1>
          <p>
            核心：@kobalab/majiang-core + majiang-ai（MIT）· 3D：Three.js WebGPURenderer / WebGL2 回退
            {seed ? ` · 种子 ${seed}` : ''}
          </p>
        </div>
        <div className="topbar__controls">
          <div className="mode-toggle" role="group" aria-label="视图模式">
            <button
              type="button"
              className={`mode-toggle__btn ${viewMode === '3d' ? 'is-active' : ''}`}
              onClick={() => switchMode('3d')}
            >
              3D 自动麻将桌
            </button>
            <button
              type="button"
              className={`mode-toggle__btn ${viewMode === '2d' ? 'is-active' : ''}`}
              onClick={() => switchMode('2d')}
            >
              2D 测试台
            </button>
          </div>
          <label className="field">
            <span>场次</span>
            <select
              value={gameLength}
              onChange={(event) => setGameLength(event.target.value as 'east' | 'hanchan')}
              title="场次选择在点击「新对局」后生效"
            >
              <option value="east">东风战</option>
              <option value="hanchan">半庄</option>
            </select>
          </label>
          <label className="field">
            <span>AI 速度</span>
            <select
              value={dwellMs}
              onChange={(event) => controller.setDwell(Number(event.target.value))}
            >
              {SPEED_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn--primary" onClick={handleNewGame}>
            新对局
          </button>
        </div>
      </header>

      {!isReady ? (
        <div className="loading">正在初始化牌局…</div>
      ) : viewMode === '3d' ? (
        <div className="table3d-wrap">
          <Table3D
            key={sceneKey}
            view={view}
            prompt={prompt}
            riichiMode={riichiMode}
            resetToken={resetToken}
            onTileClick={handleTileClick}
            onBackend={setBackend}
            onReady={() => setSceneError(null)}
            onError={(message) => setSceneError(message)}
          />
          <Table3DHud
            {...actionBarProps}
            view={view}
            backend={backend}
            onResetCamera={() => setResetToken((value) => value + 1)}
            onSwitch2D={() => switchMode('2d')}
          />
          {sceneError && (
            <div className="table3d-error-overlay">
              <div className="table3d-error-card">
                <h3>3D 场景无法启动</h3>
                <p>{sceneError}</p>
                <div className="actions">
                  <button type="button" className="btn btn--primary" onClick={() => switchMode('2d')}>
                    切换到 2D 测试台
                  </button>
                  <button type="button" className="btn" onClick={retry3D}>
                    重试 3D
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <main className="table">
          <SeatPanel player={top} position="top" />
          <SeatPanel player={left} position="left" />
          <CenterPanel view={view} {...actionBarProps} />
          <SeatPanel player={right} position="right" />
          <SeatPanel
            player={me}
            position="bottom"
            isHuman
            prompt={prompt}
            canPlayTile={canPlayTile}
            onTileClick={handleTileClick}
            riichiMode={riichiMode}
          />
        </main>
      )}

      <ResultOverlay
        result={roundResult}
        summary={finalSummary}
        players={players}
        onResume={() => {
          setRiichiMode(false);
          controller.resumeRound();
        }}
        onNewGame={handleNewGame}
      />
    </div>
  );
}
