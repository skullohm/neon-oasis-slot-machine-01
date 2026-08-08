import { BET_TIERS } from '../game/config';

interface Props {
  bet: number;
  credits: number;
  locked: boolean;
  onSelect: (bet: number) => void;
}

const TIER_COLOR = ['cyan', 'yellow', 'pink'] as const;

export function BetSelector({ bet, credits, locked, onSelect }: Props) {
  return (
    <div className="bet-row" role="group" aria-label="Bet amount">
      {BET_TIERS.map((tier, i) => {
        const unaffordable = credits < tier.bet;
        const disabled = locked || unaffordable;
        const active = bet === tier.bet;
        return (
          <button
            key={tier.bet}
            type="button"
            className="bet-btn"
            data-color={TIER_COLOR[i]}
            data-active={active}
            aria-pressed={active}
            aria-disabled={disabled}
            disabled={disabled}
            onClick={() => onSelect(tier.bet)}
          >
            <span className="bet-amount">{tier.bet}</span>
            <span className="bet-sub">
              credit{unaffordable ? 's · low' : `s · ${tier.multiplier}x`}
            </span>
          </button>
        );
      })}
    </div>
  );
}
