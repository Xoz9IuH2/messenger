import { useId } from 'react';

interface SparklineProps {
  values: number[];
  positive: boolean;
  width?: number;
  height?: number;
  filled?: boolean;
  strokeWidth?: number;
}

export function Sparkline({
  values,
  positive,
  width = 120,
  height = 40,
  filled = true,
  strokeWidth = 2,
}: SparklineProps) {
  const gradientId = useId();
  const safe = values.filter((value) => Number.isFinite(value));
  if (safe.length < 2) {
    return <svg width={width} height={height} aria-hidden="true" />;
  }
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const stepX = width / (safe.length - 1);
  const points = safe.map((value, index) => {
    const x = index * stepX;
    const y = height - ((value - min) / span) * (height - strokeWidth) - strokeWidth / 2;
    return [x, y] as const;
  });
  const line = points
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const color = positive ? 'var(--up)' : 'var(--down)';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="sparkline"
    >
      {filled ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradientId})`} stroke="none" />
        </>
      ) : null}
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
