import type { FinalSummary, PlayerView, RoundResult, WinView } from '../core/types';
import { Tile } from './Tile';

interface ResultOverlayProps {
  result: RoundResult | null;
  summary: FinalSummary | null;
  players: PlayerView[];
  onResume: () => void;
  onNewGame: () => void;
}

function formatDelta(value: number): string {
  return value > 0 ? `+${value.toLocaleString('zh-CN')}` : value.toLocaleString('zh-CN');
}

function formatPoint(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function WinBlock({ win, index }: { win: WinView; index: number }) {
  const limit = win.damanguan != null && win.damanguan > 0;
  const scoreText = limit
    ? `役满${win.damanguan && win.damanguan > 1 ? ` ×${win.damanguan}` : ''}`
    : win.fu != null && win.han != null
      ? `${win.fu}符 ${win.han}番`
      : win.han != null
        ? `${win.han}番`
        : '';

  return (
    <div className="win-block">
      <div className="win-block__head">
        <span className="win-block__title">
          {index + 1}. {win.winnerName}
        </span>
        <span className={`badge ${win.isTsumo ? 'badge--tsumo' : 'badge--ron'}`}>
          {win.isTsumo ? '自摸' : '荣和'}
        </span>
        {!win.isTsumo && win.fromName && <span className="muted">放铳：{win.fromName}</span>}
        {scoreText && <span className="win-block__score">{scoreText}</span>}
      </div>

      <div className="win-block__hand">
        {win.handTiles.map((code, tileIndex) => (
          <Tile key={`${code}-${tileIndex}`} code={code} size="sm" />
        ))}
        {win.melds.map((meld, meldIndex) => (
          <div className="meld" key={`${meld.raw}-${meldIndex}`}>
            {meld.tiles.map((tile, tileIndex) => (
              <Tile
                key={`${tile}-${tileIndex}`}
                code={tile}
                size="sm"
                called={meld.calledIndex === tileIndex}
                added={meld.addedIndex === tileIndex}
              />
            ))}
          </div>
        ))}
      </div>

      {win.yaku.length > 0 && (
        <ul className="yaku-list">
          {win.yaku.map((yaku, yakuIndex) => (
            <li key={`${yaku.name}-${yakuIndex}`}>
              <span>{yaku.name}</span>
              <strong>{yaku.han} 番</strong>
            </li>
          ))}
        </ul>
      )}

      {win.uraIndicators.length > 0 && (
        <div className="win-block__ura">
          <span className="muted">里宝牌表示牌</span>
          <div className="win-block__ura-tiles">
            {win.uraIndicators.map((code, i) => (
              <Tile key={`${code}-${i}`} code={code} size="xs" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ResultOverlay({ result, summary, players, onResume, onNewGame }: ResultOverlayProps) {
  if (!summary && !result) return null;

  if (summary) {
    return (
      <div className="overlay" role="dialog" aria-modal="true" aria-label="对局结束">
        <div className="modal modal--final">
          <p className="modal__eyebrow">GAME SET</p>
          <h2 className="modal__title">对局结束</h2>
          <table className="final-table">
            <thead>
              <tr>
                <th>顺位</th>
                <th>玩家</th>
                <th>最终点数</th>
                <th>顺位点</th>
              </tr>
            </thead>
            <tbody>
              {summary.players.map((player) => (
                <tr key={player.id} className={player.rank === 1 ? 'final-table__first' : ''}>
                  <td>{player.rank} 位</td>
                  <td>{player.name}</td>
                  <td>{player.score.toLocaleString('zh-CN')}</td>
                  <td>{formatPoint(player.point)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="modal__actions">
            <button type="button" className="btn btn--primary btn--wide" onClick={onNewGame}>
              再来一局
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!result) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="本局结果">
      <div className="modal">
        <p className="modal__eyebrow">{result.roundLabel}</p>
        <h2 className="modal__title">
          {result.kind === 'win' ? '和牌' : result.drawName ?? '流局'}
        </h2>

        {result.kind === 'win' ? (
          result.wins.map((win, index) => <WinBlock key={`${win.winnerId}-${index}`} win={win} index={index} />)
        ) : (
          <div className="draw-block">
            <p>{result.drawName ?? '流局'}</p>
            {result.tenpaiIds.length > 0 ? (
              <p className="muted">
                听牌：{result.tenpaiIds.map((id) => players[id]?.name ?? `玩家${id}`).join('、')}
              </p>
            ) : (
              <p className="muted">无人听牌</p>
            )}
          </div>
        )}

        <table className="delta-table">
          <thead>
            <tr>
              <th>玩家</th>
              <th>本局收支</th>
              <th>当前点数</th>
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3].map((id) => (
              <tr key={id}>
                <td>{players[id]?.name ?? `玩家${id}`}</td>
                <td className={result.deltas[id] > 0 ? 'positive' : result.deltas[id] < 0 ? 'negative' : ''}>
                  {formatDelta(result.deltas[id])}
                </td>
                <td>{result.scores[id].toLocaleString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="modal__actions">
          <button type="button" className="btn btn--primary btn--wide" onClick={onResume}>
            继续
          </button>
        </div>
      </div>
    </div>
  );
}
