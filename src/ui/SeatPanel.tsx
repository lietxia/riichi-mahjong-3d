import { Fragment } from 'react';
import type { LegalPrompt, PlayerView } from '../core/types';
import type { MeldView } from '../core/tiles';
import { Tile } from './Tile';

const RIVER_GROUP = 6;

interface SeatPanelProps {
  player: PlayerView;
  position: 'top' | 'left' | 'right' | 'bottom';
  isHuman?: boolean;
  prompt?: LegalPrompt | null;
  canPlayTile?: (code: string, isDrawn: boolean) => boolean;
  onTileClick?: (code: string, isDrawn: boolean) => void;
  riichiMode?: boolean;
}

function MeldRow({ melds, compact }: { melds: MeldView[]; compact: boolean }) {
  if (melds.length === 0) return null;
  const size = compact ? 'xs' : 'sm';
  return (
    <div className="melds" aria-label="副露">
      {melds.map((meld, meldIndex) => (
        <div className="meld" key={`${meld.raw}-${meldIndex}`}>
          {meld.tiles.map((tile, tileIndex) => (
            <Tile
              key={`${tile}-${tileIndex}`}
              code={tile}
              size={size}
              called={meld.calledIndex === tileIndex}
              added={meld.addedIndex === tileIndex}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SeatPanel({
  player,
  position,
  isHuman = false,
  prompt = null,
  canPlayTile,
  onTileClick,
  riichiMode = false,
}: SeatPanelProps) {
  const compact = position !== 'bottom';
  const handInteractive = isHuman && !!onTileClick && !!canPlayTile;
  const discarding = prompt?.mode === 'self' || prompt?.mode === 'afterCall';

  return (
    <section className={`seat seat--${position} ${player.isTurn ? 'seat--turn' : ''}`}>
      <header className="seat__header">
        <div className="seat__identity">
          <span className="seat__name">{player.name}</span>
          <span className="badge badge--wind" title="自风">
            {player.seatWind}
          </span>
          {player.isDealer && (
            <span className="badge badge--dealer" title="庄家">
              亲
            </span>
          )}
          {player.riichi && <span className="badge badge--riichi">立直</span>}
          {player.isTurn && <span className="seat__turn-dot" title="当前行动" />}
        </div>
        <div className="seat__score">{player.score.toLocaleString('zh-CN')}</div>
      </header>

      {isHuman ? (
        <div className="hand hand--own" aria-label="你的手牌">
          {(player.hand ?? []).map((code, index) => {
            const playable = handInteractive && canPlayTile ? canPlayTile(code, false) : false;
            const clickable = handInteractive && discarding;
            return (
              <Tile
                key={`${code}-${index}`}
                code={code}
                size="md"
                clickable={clickable}
                disabled={clickable && !playable}
                riichi={riichiMode && playable}
                onClick={clickable ? () => onTileClick?.(code, false) : undefined}
              />
            );
          })}
          {player.drawn && (
            <div className="hand__drawn">
              {(() => {
                const playable = handInteractive && canPlayTile ? canPlayTile(player.drawn, true) : false;
                const clickable = handInteractive && discarding;
                return (
                  <Tile
                    code={player.drawn}
                    size="md"
                    clickable={clickable}
                    disabled={clickable && !playable}
                    riichi={riichiMode && playable}
                    onClick={clickable ? () => onTileClick?.(player.drawn as string, true) : undefined}
                  />
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <div className="hand hand--backs" aria-label="对手手牌（暗牌）">
          {Array.from({ length: player.handBacks }, (_, index) => (
            <Tile key={index} faceDown size="xs" />
          ))}
        </div>
      )}

      <MeldRow melds={player.melds} compact={compact} />

      <div className="river" aria-label="牌河">
        <span className="river__label">牌河</span>
        <div className="river__tiles">
          {player.discards.length === 0 ? (
            <span className="muted">—</span>
          ) : (
            player.discards.map((discard, index) => (
              <Fragment key={`${discard.code}-${index}`}>
                {index > 0 && index % RIVER_GROUP === 0 && <span className="river__break" aria-hidden="true" />}
                <Tile code={discard.code} size="xs" riichi={discard.riichi} />
              </Fragment>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
