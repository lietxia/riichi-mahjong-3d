import type { LegalPrompt } from '../core/types';
import { promptHint } from '../core/legal';
import {
  chiActionLabel,
  meldActionLabel,
  openKanActionLabel,
  ponActionLabel,
} from '../core/tiles';

export interface ActionBarProps {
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
  variant?: 'default' | 'floating';
}

export function ActionBar({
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
  variant = 'default',
}: ActionBarProps) {
  return (
    <div className={`prompt prompt--${variant}`}>
      <p className="prompt__hint">{promptHint(prompt, riichiMode)}</p>
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn--tiny" onClick={onDismissError}>
            关闭
          </button>
        </div>
      )}
      {prompt && (
        <div className="actions" aria-label="可用操作">
          {prompt.mode === 'self' && (
            <>
              {prompt.canTsumo && (
                <button type="button" className="btn btn--primary" onClick={onTsumo}>
                  自摸
                </button>
              )}
              {prompt.canRiichi && (
                <button
                  type="button"
                  className={`btn btn--gold ${riichiMode ? 'btn--active' : ''}`}
                  onClick={onToggleRiichi}
                >
                  {riichiMode ? '取消立直' : '立直'}
                </button>
              )}
              {prompt.gangs.map((meld) => (
                <button key={meld} type="button" className="btn" onClick={() => onGang(meld)}>
                  {meldActionLabel(meld, 'self')}
                </button>
              ))}
              {prompt.canNineTerminals && (
                <button type="button" className="btn" onClick={onNineTerminals}>
                  九种九牌
                </button>
              )}
            </>
          )}

          {(prompt.mode === 'response' || prompt.mode === 'chankan') && (
            <>
              {prompt.canRon && (
                <button type="button" className="btn btn--primary" onClick={onRon}>
                  荣和
                </button>
              )}
              {prompt.chi.map((meld) => (
                <button key={meld} type="button" className="btn" onClick={() => onChi(meld)}>
                  {chiActionLabel(meld)}
                </button>
              ))}
              {prompt.pon.map((meld) => (
                <button key={meld} type="button" className="btn" onClick={() => onPon(meld)}>
                  {ponActionLabel(meld)}
                </button>
              ))}
              {prompt.kan.map((meld) => (
                <button key={meld} type="button" className="btn" onClick={() => onKan(meld)}>
                  {openKanActionLabel(meld)}
                </button>
              ))}
              {prompt.canPass && (
                <button type="button" className="btn btn--ghost" onClick={onPass}>
                  跳过
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
