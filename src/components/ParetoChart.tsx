import { CheckCircle2, Sparkles } from "lucide-react";
import { Badge } from "../ui";
import { formatPct } from "../lib/stats";
import type { OptimizationConstraints, ParetoCandidate, PolicyConfig } from "../lib/types";

interface ParetoChartProps {
  candidates: ParetoCandidate[];
  activePolicy: PolicyConfig;
  constraints: OptimizationConstraints;
  onSelectCandidate: (candidate: ParetoCandidate) => void;
}

export function ParetoChart({
  candidates,
  activePolicy,
  constraints,
  onSelectCandidate,
}: ParetoChartProps) {
  const width = 560;
  const height = 230;
  const padL = 48;
  const padR = 20;
  const padT = 28;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxX = Math.max(
    0.45,
    constraints.max_queue_rate * 1.15,
    ...candidates.map((c) => c.queue_rate * 1.1)
  );
  const lowestCatch = candidates.length
    ? Math.min(...candidates.map((c) => c.combined_catch_rate))
    : 0.4;
  const minY = lowestCatch < 0.4 ? 0 : 0.4;
  const maxY = 1.0;
  const yTicks = minY === 0 ? [0, 0.25, 0.5, 0.75, 1.0] : [0.4, 0.55, 0.7, 0.85, 1.0];

  const xPos = (q: number) => padL + (Math.min(maxX, Math.max(0, q)) / maxX) * plotW;
  const yPos = (r: number) => padT + (1 - (Math.min(maxY, Math.max(minY, r)) - minY) / (maxY - minY)) * plotH;

  const polylinePoints = candidates
    .map((c) => `${xPos(c.queue_rate).toFixed(1)},${yPos(c.combined_catch_rate).toFixed(1)}`)
    .join(" ");

  const constraintX = xPos(constraints.max_queue_rate);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-md border border-border bg-background p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label="Pareto frontier of review queue load versus AI and humanized catch rate"
        >
          {/* Horizontal grid lines */}
          {yTicks.map((tick) => {
            const y = yPos(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--color-border)"
                  strokeDasharray={tick === minY ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--color-text-tertiary)"
                  fontSize={10}
                  fontFamily="monospace"
                >
                  {Math.round(tick * 100)}%
                </text>
              </g>
            );
          })}

          {/* Vertical Max Review Queue cap line */}
          <line
            x1={constraintX}
            y1={padT}
            x2={constraintX}
            y2={height - padB}
            stroke="var(--color-warning)"
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          <text
            x={
              constraintX > width - padR - 60
                ? width - padR
                : constraintX < padL + 60
                  ? padL
                  : constraintX
            }
            y={padT - 10}
            textAnchor={
              constraintX > width - padR - 60
                ? "end"
                : constraintX < padL + 60
                  ? "start"
                  : "middle"
            }
            fill="var(--color-warning)"
            fontSize={10}
            fontWeight={600}
            fontFamily="monospace"
          >
            Max Queue {Math.round(constraints.max_queue_rate * 100)}%
          </text>

          {/* X-axis ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const val = maxX * frac;
            const x = xPos(val);
            return (
              <text
                key={frac}
                x={x}
                y={height - 14}
                textAnchor="middle"
                fill="var(--color-text-tertiary)"
                fontSize={10}
                fontFamily="monospace"
              >
                {Math.round(val * 100)}%
              </text>
            );
          })}

          {/* Axis labels */}
          <text
            x={padL + plotW / 2}
            y={height - 2}
            textAnchor="middle"
            fill="var(--color-text-secondary)"
            fontSize={10}
            fontWeight={600}
          >
            Human Review Queue Load (% of docs flagged)
          </text>

          {/* Frontier curve */}
          {candidates.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth={2}
              points={polylinePoints}
            />
          )}

          {/* Operating points */}
          {candidates.map((c) => {
            const cx = xPos(c.queue_rate);
            const cy = yPos(c.combined_catch_rate);
            const isActive = activePolicy.policy_id === c.id;
            const dotFill = !c.meets_constraints
              ? "var(--color-warning)"
              : c.fpr === 0
                ? "var(--color-success)"
                : "var(--color-primary)";
            const fprLabel = c.fpr !== null ? formatPct(c.fpr, 2) : "N/A (no human labels)";

            return (
              <g
                key={c.id}
                onClick={() => onSelectCandidate(c)}
                className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                role="button"
                tabIndex={0}
                aria-label={`Select operating point ${c.tier_label}: FPR ${fprLabel}, Catch ${formatPct(c.combined_catch_rate, 1)}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectCandidate(c);
                  }
                }}
              >
                <title>{`${c.tier_label}: Catch ${formatPct(c.combined_catch_rate, 1)} · Queue ${formatPct(c.queue_rate, 1)} · FPR ${fprLabel}`}</title>
                {isActive && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={11}
                    fill="none"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 6.5 : 5}
                  fill={dotFill}
                  stroke="var(--color-surface)"
                  strokeWidth={2}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Clickable Operating-Point Cards (clean on both mobile and desktop) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {candidates.map((c) => {
          const isActive = activePolicy.policy_id === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCandidate(c)}
              aria-pressed={isActive}
              className={
                isActive
                  ? "tint-primary flex flex-col gap-1.5 rounded-md border p-3 text-left transition-all"
                  : "flex flex-col gap-1.5 rounded-md border border-border bg-surface p-3 text-left transition-colors hover:bg-background"
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
                  {c.tier_label === "Balanced (Recommended)" ? (
                    <Sparkles className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                  ) : isActive ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                  ) : null}
                  {c.tier_label}
                </span>
                <Badge
                  variant={
                    !c.meets_constraints
                      ? "warning"
                      : c.fpr === null
                        ? "neutral"
                        : c.fpr === 0
                          ? "success"
                          : "primary"
                  }
                >
                  {c.fpr !== null ? `FPR ${formatPct(c.fpr, 2)}` : "FPR —"}
                </Badge>
              </div>
              <div className="flex items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                <span className="font-semibold text-text-primary">
                  Catch {formatPct(c.combined_catch_rate, 0)}
                </span>
                <span className="text-text-secondary">Queue {formatPct(c.queue_rate, 1)}</span>
              </div>
              <div className="text-[11px] text-text-tertiary">
                AI ≥ {Math.round(c.policy.thresholds.review_fraction_ai * 100)}% · Hum ≥{" "}
                {Math.round(c.policy.thresholds.review_humanizer_score * 100)}%
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
