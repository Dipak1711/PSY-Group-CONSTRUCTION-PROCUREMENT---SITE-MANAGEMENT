import { useEffect, useRef, useState } from 'react';

/** Site clips played one after another in an endless loop. Add a file here to lengthen it. */
const CLIPS = ['/login-1.mp4', '/login-2.mp4'];
const FADE = 0.8; // seconds of overlap between two clips

export function LoginFilm() {
  const [active, setActive] = useState(0);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  useEffect(() => {
    const v = videos.current[active];
    if (!v) return;
    v.currentTime = 0;
    v.play().catch(() => {}); // the browser may hold autoplay until the page is touched
  }, [active]);
  return (
    <div className="relative hidden overflow-hidden border-r border-stone-200 bg-white lg:block">
      <img src="/logo.svg" alt="PSY Group" className="absolute top-8 left-1/2 z-20 h-16 -translate-x-1/2" />
      {/* The clips are tall: sized so the whole site stays in view below the logo, with the edges fading into the white. */}
      {CLIPS.map((src, i) => (
        <video key={src} ref={(el) => { videos.current[i] = el; }} src={src} muted playsInline preload="auto" aria-hidden="true"
          onTimeUpdate={(e) => { const v = e.currentTarget; if (i === active && v.duration - v.currentTime <= FADE) setActive((i + 1) % CLIPS.length); }}
          className={`absolute top-[56%] left-1/2 h-[min(125%,89vw)] max-w-none -translate-x-1/2 -translate-y-[52%] brightness-[1.04] transition-opacity duration-700 [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent),linear-gradient(transparent_15%,#000_21%,#000_84%,transparent_90%)] ${i === active ? 'z-10 opacity-100' : 'z-0 opacity-0 delay-700'}`} />
      ))}
    </div>
  );
}
