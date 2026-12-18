import { useRef, type ReactNode } from 'react';

type Props = {
  onChange: (code: string, pressed: boolean) => void;
  code: string;
  label: string;
  children?: ReactNode;
};

// Each button owns its pointer. Releasing one thumb must not cancel the other.
export function GameKey({ onChange, code, label, children }: Props) {
  const held = useRef<number | null>(null);
  const release = (id: number) => {
    if (id !== held.current) return;
    held.current = null;
    // Let the game sample even a tap shorter than one frame.
    requestAnimationFrame(() => {
      if (held.current === null) onChange(code, false);
    });
  };

  return (
    <button
      type="button"
      className="virtual-btn"
      aria-label={label}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (held.current !== null || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        held.current = event.pointerId;
        onChange(code, true);
      }}
      onPointerUp={event => release(event.pointerId)}
      onPointerCancel={event => release(event.pointerId)}
      onLostPointerCapture={event => release(event.pointerId)}
      onClick={event => {
        if (event.detail !== 0 || held.current !== null) return;
        onChange(code, true);
        requestAnimationFrame(() => {
          if (held.current === null) onChange(code, false);
        });
      }}
    >
      {children ?? label}
    </button>
  );
}
