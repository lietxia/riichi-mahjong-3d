import { parseTile } from '../core/tiles';
import { tileSvgUrl } from '../core/tileAssets';

export type TileSize = 'xs' | 'sm' | 'md' | 'lg';

interface TileProps {
  code?: string;
  faceDown?: boolean;
  size?: TileSize;
  onClick?: () => void;
  clickable?: boolean;
  disabled?: boolean;
  riichi?: boolean;
  called?: boolean;
  added?: boolean;
  dim?: boolean;
  title?: string;
}

export function Tile({
  code,
  faceDown = false,
  size = 'sm',
  onClick,
  clickable = false,
  disabled = false,
  riichi = false,
  called = false,
  added = false,
  dim = false,
  title,
}: TileProps) {
  const sizeClass = `tile--${size}`;

  if (faceDown) {
    return <div className={`tile ${sizeClass} tile--back`} aria-hidden="true" />;
  }

  if (!code) {
    return <div className={`tile ${sizeClass} tile--empty`} aria-hidden="true" />;
  }

  const tile = parseTile(code);
  const classes = [
    'tile',
    sizeClass,
    tile.isHonor ? 'tile--honor' : 'tile--number',
    tile.isRed ? 'tile--red' : '',
    riichi ? 'tile--riichi' : '',
    called ? 'tile--called' : '',
    added ? 'tile--added' : '',
    dim ? 'tile--dim' : '',
    clickable && !disabled ? 'tile--clickable' : '',
    disabled ? 'tile--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <img
      className="tile__art"
      src={tileSvgUrl(tile.code)}
      alt={tile.label}
      draggable={false}
      loading="eager"
    />
  );

  if (onClick && clickable && !disabled) {
    return (
      <button type="button" className={classes} onClick={onClick} title={title ?? tile.label}>
        {content}
      </button>
    );
  }

  return (
    <div className={classes} title={title ?? tile.label} aria-label={tile.label}>
      {content}
    </div>
  );
}
