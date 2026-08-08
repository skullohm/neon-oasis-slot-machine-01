interface Props {
  muted: boolean;
  showPrompt: boolean;
  onToggle: () => void;
}

/**
 * Defaults to muted: browsers block autoplay audio anyway, so the honest thing
 * is to start silent and offer the switch.
 */
export function MuteToggle({ muted, showPrompt, onToggle }: Props) {
  return (
    <div className="mute-wrap">
      {muted && showPrompt && (
        <span className="mute-prompt" aria-hidden="true">
          Sound on →
        </span>
      )}
      <button
        type="button"
        className="mute-btn"
        data-muted={muted}
        aria-pressed={!muted}
        aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
        onClick={onToggle}
      >
        <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
          <path
            className="ink-core"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z"
          />
          {muted ? (
            <path className="ink-core" fill="none" strokeLinecap="round" d="M16 9.5l5 5M21 9.5l-5 5" />
          ) : (
            <path className="ink-core" fill="none" strokeLinecap="round" d="M15.5 9c1.4 1.7 1.4 4.3 0 6M18.5 6.5c2.7 3 2.7 8 0 11" />
          )}
        </svg>
        <span className="sr-only">{muted ? 'Sound off' : 'Sound on'}</span>
      </button>
    </div>
  );
}
