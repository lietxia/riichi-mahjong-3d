import type { TableView } from '../core/types';
import { ActionBar, type ActionBarProps } from './ActionBar';
import { Tile } from './Tile';

interface Table3DHudProps extends Omit<ActionBarProps, 'variant'> {
  view: TableView;
  backend: 'WebGPU' | 'WebGL2' | null;
  onResetCamera: () => void;
  onSwitch2D: () => void;
}

function SeatCard({ player }: { player: TableView['players'][number] }) {
  return (
    <div className={`hud3d__seat hud3d__seat--${player.id} ${player.isTurn ? 'hud3d__seat--turn' : ''}`}>
      <div className="hud3d__seat-top">
        <span className="hud3d__seat-name">{player.name}</span>
        <span className="badge badge--wind">{player.seatWind}</span>
        {player.isDealer && <span className="badge badge--dealer">亲</span>}
        {player.riichi && <span className="badge badge--riichi">立直</span>}
        {player.isTurn && <span className="seat__turn-dot" />}
      </div>
      <div className="hud3d__seat-score">{player.score.toLocaleString('zh-CN')}</div>
    </div>
  );
}

export function Table3DHud({
  view,
  backend,
  onResetCamera,
  onSwitch2D,
  prompt,
  riichiMode,
  onToggleRiichi,
  onTsumo,
  onRon,
  onNineTerminals,
  onPass,
  onGang,
  onChi,
  onPon,
  onKan,
  error,
  onDismissError,
}: Table3DHudProps) {
  return (
    <div className="hud3d">
      <div className="hud3d__topleft">
        <div className="hud3d__round">
          <span className="hud3d__round-name">{view.roundLabel}</span>
          <span className="badge badge--honba">本场 {view.honba}</span>
          <span className="badge badge--sticks">供托 {view.riichiSticks}</span>
          <span className="hud3d__remaining">余牌 {view.remainingTiles}</span>
        </div>
        <div className="hud3d__dora">
          <span className="hud3d__label">宝牌</span>
          {view.doraIndicators.length === 0 ? (
            <span className="muted">—</span>
          ) : (
            view.doraIndicators.map((code, index) => <Tile key={`${code}-${index}`} code={code} size="xs" />)
          )}
        </div>
      </div>

      <div className="hud3d__topright">
        <span className={`backend-badge ${backend === 'WebGPU' ? 'backend-badge--webgpu' : 'backend-badge--webgl'}`}>
          {backend ?? '初始化中'}
        </span>
        <button type="button" className="btn btn--tiny btn--ghost" onClick={onResetCamera}>
          复位视角
        </button>
        <button type="button" className="btn btn--tiny btn--ghost" onClick={onSwitch2D}>
          2D 测试台
        </button>
      </div>

      {view.players.map((player) => (
        <SeatCard key={player.id} player={player} />
      ))}

      <div className="hud3d__actions">
        <ActionBar
          prompt={prompt}
          riichiMode={riichiMode}
          onToggleRiichi={onToggleRiichi}
          onTsumo={onTsumo}
          onRon={onRon}
          onNineTerminals={onNineTerminals}
          onPass={onPass}
          onGang={onGang}
          onChi={onChi}
          onPon={onPon}
          onKan={onKan}
          error={error}
          onDismissError={onDismissError}
          variant="floating"
        />
      </div>

      <div className="hud3d__hint">拖动旋转 · 滚轮缩放 · 双击复位 · 点击手牌切牌</div>
    </div>
  );
}
