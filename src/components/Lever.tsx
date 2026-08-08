import { useLever } from '../hooks/useLever';

interface Props {
  disabled: boolean;
  onPull: () => void;
}

/** A second way to spin. Drag it down, release, it springs back. */
export function Lever({ disabled, onPull }: Props) {
  const { handleRef, handlers } = useLever(onPull, disabled);

  return (
    <div className="lever" data-disabled={disabled} aria-hidden="true">
      <div className="lever-mount" />
      <div className="lever-shaft-track" />
      <div className="lever-handle" ref={handleRef} {...handlers}>
        <div className="lever-shaft" />
        <div className="lever-knob" />
      </div>
    </div>
  );
}
