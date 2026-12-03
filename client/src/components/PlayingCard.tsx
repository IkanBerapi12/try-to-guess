import React from 'react';
import { SUIT_META } from '@shared/cards';
import { Card } from '@shared/types';

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  highlighted?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  selected = false,
  highlighted = false,
  compact = false,
  onClick,
}) => {
  const meta = SUIT_META[card.suit];
  const cls = [
    'playing-card',
    meta.isRed ? 'suit-red' : 'suit-dark',
    selected ? 'selected' : '',
    highlighted ? 'highlighted' : '',
    compact ? 'compact' : '',
    onClick ? 'clickable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={!onClick}
      aria-label={`${card.rank} ${meta.label}`}
    >
      <div className="card-corner top">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit-sm">{meta.symbol}</span>
      </div>
      <div className="card-center-suit">{meta.symbol}</div>
      <div className="card-corner bottom">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit-sm">{meta.symbol}</span>
      </div>
    </button>
  );
};

export const CardBack: React.FC<{ small?: boolean }> = ({ small = false }) => (
  <div className={`card-back ${small ? 'small' : ''}`} aria-hidden="true">
    <div className="card-back-inner" />
  </div>
);
