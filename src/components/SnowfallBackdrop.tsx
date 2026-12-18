import React, { useMemo } from 'react';

interface SnowFlake {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
}

export const SnowfallBackdrop: React.FC = () => {
  const flakes = useMemo<SnowFlake[]>(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const seed = (i * 37 + 13) % 100;
      const size = 3 + (i % 4) * 1.6;
      return {
        id: i,
        left: `${(i * 3.6 + (seed % 5)) % 98}%`,
        size,
        duration: `${10 + (i % 7) * 2.2}s`,
        delay: `${-((i * 1.7) % 14)}s`,
        drift: `${i % 2 === 0 ? 22 : -22}px`,
        opacity: 0.35 + (i % 4) * 0.14,
      };
    });
  }, []);

  const lights = useMemo(() => {
    const colors = ['#f3c65f', '#e03e3e', '#2ea86e', '#fff4cc'];
    return Array.from({ length: 18 }, (_, i) => ({
      id: i,
      color: colors[i % colors.length],
      delay: `${(i % 6) * 0.45}s`,
      duration: `${2.4 + (i % 3) * 0.6}s`,
    }));
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Rich radial pine atmosphere */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(212, 165, 55, 0.14) 0%, rgba(13, 45, 33, 0.45) 38%, rgba(5, 20, 14, 0.96) 100%)',
        }}
      />

      {/* Festive subtle fairy light garland along top edge */}
      <div className="absolute top-0 inset-x-0 flex items-start justify-around px-3 pt-1 opacity-85">
        {lights.map((light) => (
          <div key={light.id} className="flex flex-col items-center">
            <span className="h-2.5 w-px bg-[#d4a537]/35" />
            <span
              className="twinkle-light block h-2 w-2 rounded-full"
              style={
                {
                  backgroundColor: light.color,
                  boxShadow: `0 0 10px 2px ${light.color}`,
                  '--twinkle-delay': light.delay,
                  '--twinkle-duration': light.duration,
                } as React.CSSProperties
              }
            />
          </div>
        ))}
      </div>

      {/* Continuous snowfall */}
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="snowflake absolute top-0 rounded-full bg-[#fffaf0]"
          style={
            {
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              '--snow-duration': flake.duration,
              '--snow-delay': flake.delay,
              '--snow-drift': flake.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
