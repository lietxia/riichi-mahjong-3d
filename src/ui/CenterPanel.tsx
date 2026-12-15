import type { LegalPrompt, TableView } from '../core/types';
import { tileLabel } from '../core/tiles';
import { ActionBar } from './ActionBar';
import { Tile } from './Tile';

interface CenterPanelProps {
  view: TableView;
  prompt: LegalPrompt | null;
  riichiMode: boolean;
  onToggleRiichi: () => void;
  onTsumo: () => void;
  onRon: () => void;
  onNineTerminals: () => void;
  onPass: () => void;
  onGang: (meld: string) => void;
  onChi: (meld: string) => void;
  onPon: (meld: string) => void;
  onKan: (meld: string) => void;
  error: string | null;
  onDismissError: () => void;
}

export function CenterPanel({
  view,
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
}: CenterPanelProps) {
  const turnPlayer = view.turnPlayerId != null ? view.players[view.turnPlayerId] : null;
  const isMyTurn = view.turnPlayerId === 0;

  return (
    <section className="center">
      <div className="center__topline">
        <div className="center__round">
          <span className="center__round-name">{view.roundLabel}</span>
          <span className="badge badge--honba">本场 {view.honba}</span>
          <span className="badge badge--sticks">供托 {view.riichiSticks}</span>
        </div>
        <div className="center__remaining">
          <strong>{view.remainingTiles}</strong>
          <span className="muted">余牌</span>
        </div>
      </div>

      <div className="center__turn">
        <span className={`turn-pill ${isMyTurn ? 'turn-pill--me' : ''}`}>
          {turnPlayer ? `${turnPlayer.name} 行动中` : view.phase === 'playing' ? '发牌中…' : '本局结束'}
        </span>
        <span className="center__message">{view.message}</span>
      </div>

      <div className="dora" aria-label="宝牌信息">
        <div className="dora__block">
          <span className="dora__label">宝牌表示牌</span>
          <div className="dora__tiles">
            {view.doraIndicators.length === 0 ? (
              <span className="muted">—</span>
            ) : (
              view.doraIndicators.map((code, index) => <Tile key={`${code}-${index}`} code={code} size="sm" />)
            )}
          </div>
        </div>
        <div className="dora__block">
          <span className="dora__label">当前宝牌</span>
          <span className="dora__names">
            {view.doraTiles.length === 0 ? '—' : view.doraTiles.map((code) => tileLabel(code)).join(' ')}
          </span>
        </div>
      </div>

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
      />
    </section>
  );
}
