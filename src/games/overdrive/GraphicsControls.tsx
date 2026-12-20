import { Check } from 'lucide-react';
import { qualities, type Graphics } from './graphics.ts';

const descriptions = {
  Performance: 'Classic city scenery and static reflections for smoother racing.',
  Balanced: 'Adds shadows and reduced-resolution reflections.',
  High: 'Full detail and live reflections. Best on faster devices.',
};

export function GraphicsControls({
  graphics,
  changeGraphics,
}: {
  graphics: Graphics;
  changeGraphics: (next: Graphics) => void;
}) {
  return (
    <div className="od-graphics">
      <div className="od-qualities" role="group" aria-label="Graphics quality">
        {qualities.map((quality) => (
          <button
            key={quality}
            type="button"
            aria-pressed={quality === graphics.quality}
            onClick={() => changeGraphics({ ...graphics, quality })}
          >
            {quality === graphics.quality && <Check aria-hidden="true" />}
            {quality}
          </button>
        ))}
      </div>
      <p>{descriptions[graphics.quality]}</p>
      <button
        className="od-fps-toggle"
        type="button"
        role="switch"
        aria-checked={graphics.showFps}
        onClick={() => changeGraphics({ ...graphics, showFps: !graphics.showFps })}
      >
        Show FPS <span aria-hidden="true" />
      </button>
    </div>
  );
}
