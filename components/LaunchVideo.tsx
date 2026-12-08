"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The 20-second launch film. Plays muted while on screen (and pauses when
 * scrolled away); "Play with sound" restarts it unmuted. With reduced motion
 * it never autoplays: the poster shows and the person presses play.
 */
export function LaunchVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.5 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);

  return (
    <figure className="relative overflow-hidden rounded-[2rem] bg-surface shadow-float">
      <video
        ref={ref}
        className="block aspect-video w-full"
        src="/media/slidecram-launch.mp4"
        poster="/media/slidecram-launch.jpg"
        muted={muted}
        loop
        playsInline
        preload="metadata"
        controls={!muted}
        aria-label="20-second SlideCram launch video: a student with an exam at 9 turns lecture slides into flashcards and is ready by morning."
      />
      {muted && (
        <button
          type="button"
          onClick={() => {
            const v = ref.current;
            if (!v) return;
            setMuted(false);
            v.muted = false;
            v.currentTime = 0;
            v.play().catch(() => {});
          }}
          className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-medium text-white backdrop-blur-md hover:bg-black/80"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
          </svg>
          Play with sound
        </button>
      )}
    </figure>
  );
}
