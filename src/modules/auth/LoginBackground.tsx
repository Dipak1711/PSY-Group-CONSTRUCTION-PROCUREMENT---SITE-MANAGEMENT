import { BrickWall, Drill, Hammer, HardHat, PaintRoller, Ruler, Wrench, Zap } from 'lucide-react';
import './login-background.css';

// Icon, distance from the left (%), size (px), loop length (s), start offset (s).
// The middle is left clear for the form. Negative offsets fill the screen from the first moment.
const ICONS = [
  [HardHat, 6, 34, 19, -3],
  [Wrench, 14, 24, 23, -15],
  [BrickWall, 4, 28, 27, -21],
  [Ruler, 11, 30, 21, -10],
  [Hammer, 88, 30, 22, -6],
  [Zap, 93, 22, 18, -13],
  [Drill, 84, 32, 26, -19],
  [PaintRoller, 91, 28, 24, -1],
] as const;

export function LoginBackground() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="lb-grid" />
      <div className="lb-glow lb-glow-1" />
      <div className="lb-glow lb-glow-2" />
      {ICONS.map(([Icon, left, size, duration, delay]) => (
        <Icon key={`${left}-${size}`} className="lb-icon" size={size} strokeWidth={1.6} style={{ left: `${left}%`, animationDuration: `${duration}s`, animationDelay: `${delay}s` }} />
      ))}
    </div>
  );
}
