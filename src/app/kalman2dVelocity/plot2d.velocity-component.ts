import { Component, computed, input, signal } from '@angular/core';

interface Arrow {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  head: string;
}

export interface Point2D {
  x: number;
  y: number;
  /** Velocity. When set, an arrow is drawn from the point. */
  vx?: number;
  vy?: number;
  label?: string;
  /** Position variance. */
  cov?: { xx: number; xy: number; yy: number };
}

@Component({
  selector: 'plot2d-velocity-trajectory',
  standalone: true,
  template: `
    <svg [attr.viewBox]="'0 0 ' + SIZE + ' ' + SIZE" class="plot">
      <!-- grid and tick labels -->
      @for (t of xTicks(); track t) {
        <line
          [attr.x1]="sx(t)"
          [attr.x2]="sx(t)"
          [attr.y1]="PAD"
          [attr.y2]="SIZE - PAD"
          class="grid"
        />
        <text [attr.x]="sx(t)" [attr.y]="SIZE - PAD + 16" class="tick" text-anchor="middle">
          {{ t.toFixed(1) }}
        </text>
      }
      @for (t of yTicks(); track t) {
        <line
          [attr.x1]="PAD"
          [attr.x2]="SIZE - PAD"
          [attr.y1]="sy(t)"
          [attr.y2]="sy(t)"
          class="grid"
        />
        <text [attr.x]="PAD - 6" [attr.y]="sy(t) + 4" class="tick" text-anchor="end">
          {{ t.toFixed(1) }}
        </text>
      }

      @if (confidenceCheck()) {
        @if (ellipse(estimates()[estimates().length - 1]); as e) {
          <ellipse
            [attr.cx]="e.cx"
            [attr.cy]="e.cy"
            [attr.rx]="e.rx"
            [attr.ry]="e.ry"
            [attr.transform]="'rotate(' + e.deg + ' ' + e.cx + ' ' + e.cy + ')'"
            class="ellipse"
          />
        }
      }

      @if (ifTruePoints()) {
        @if (connections()) {
          <polyline [attr.points]="path(truth())" class="truth-line" />
        }
        @for (t of truth(); track $index) {
          <circle
            [attr.cx]="sx(t.x)"
            [attr.cy]="sy(t.y)"
            [attr.r]="dotRadius()"
            class="truth-center"
          />
          @if (t.label && showLabels()) {
            <text [attr.x]="sx(t.x) + 6" [attr.y]="sy(t.y) + 12" class="label truth-label">
              {{ t.label }}
            </text>
          }
        }
      }

      <!-- measurements -->
      @if (ifMeasurements()) {
        @if (connections()) {
          <polyline [attr.points]="path(measurements())" class="meas-line" />
        }
        @for (p of measurements(); track $index) {
          <circle [attr.cx]="sx(p.x)" [attr.cy]="sy(p.y)" [attr.r]="dotRadius()" class="meas-dot" />
          @if (p.label && showLabels()) {
            <text [attr.x]="sx(p.x) + 6" [attr.y]="sy(p.y) + 12" class="label meas-label">
              {{ p.label }}
            </text>
          }
        }
      }

      <!-- Kalman estimate -->
      @if (ifEstimates()) {
        @if (connections()) {
          <polyline [attr.points]="path(estimates())" class="est-line" />
        }
        @for (p of estimates(); track $index) {
          <circle [attr.cx]="sx(p.x)" [attr.cy]="sy(p.y)" [attr.r]="dotRadius()" class="est-dot" />
          @if (p.label && showLabels()) {
            <text [attr.x]="sx(p.x) + 6" [attr.y]="sy(p.y) + 12" class="label est-label">
              {{ p.label }}
            </text>
          }
        }
        @if (showArrows()) {
          @if (arrow(estimates()[estimates().length - 1]); as a) {
            <line
              [attr.x1]="a.x1"
              [attr.x2]="a.x2"
              [attr.y1]="a.y1"
              [attr.y2]="a.y2"
              class="est-arrow"
            />
            <polygon [attr.points]="a.head" class="est-arrow-head" />
          }
        }
      }
    </svg>

    <div class="legend">
      <label class="toggle">
        <input
          class="sw truth"
          type="checkbox"
          [checked]="ifTruePoints()"
          (change)="ifTruePoints.set($any($event.target).checked)"
        />
        True value
      </label>
      <label class="toggle">
        <input
          class="sw meas"
          type="checkbox"
          [checked]="ifMeasurements()"
          (change)="ifMeasurements.set($any($event.target).checked)"
        />
        Measurement
      </label>
      <label class="toggle">
        <input
          class="sw est"
          type="checkbox"
          [checked]="ifEstimates()"
          (change)="ifEstimates.set($any($event.target).checked)"
        />
        Kalman estimate
      </label>
    </div>
    <div class="legend">
      <label class="toggle">
        <input
          class="label-check"
          type="checkbox"
          [checked]="showLabels()"
          (change)="showLabels.set($any($event.target).checked)"
        />
        Step labels
      </label>

      @if (withVelocity()) {
        <label class="toggle">
          <input
            class="label-check"
            type="checkbox"
            [checked]="showArrows()"
            (change)="showArrows.set($any($event.target).checked)"
          />
          Velocity arrows
        </label>
      }

      <label class="toggle">
        <input
          class="label-check"
          type="checkbox"
          [checked]="connections()"
          (change)="connections.set($any($event.target).checked)"
        />
        Connections
      </label>
    </div>
    <div class="legend">
      <label class="toggle">
        <input
          class="label-check"
          type="checkbox"
          [checked]="confidenceCheck()"
          (change)="confidenceCheck.set($any($event.target).checked)"
        />
        Confidence on/off
      </label>

      <label class="confidence-input toggle">
        Confidence level:
        <input
          type="number"
          min="1"
          max="99"
          step="1"
          [value]="confidencePct()"
          (input)="setConfidence($any($event.target).value)"
        />%
      </label>
    </div>
  `,
  styles: [
    `
      .plot {
        width: 100%;
        max-width: 1200px;
        background: #fafafa;
        border: 1px solid #ddd;
        border-radius: 4px;
        margin: 2rem auto;
      }
      .grid {
        stroke: #e4e4e4;
        stroke-width: 1;
      }
      .tick {
        font: 10px monospace;
        fill: #777;
      }
      .truth-center {
        fill: #888;
      }
      .truth-line {
        fill: none;
        stroke: #888;
        stroke-width: 1.5;
      }
      .meas-dot {
        fill: #2a78d6;
        opacity: 0.55;
      }
      .meas-line {
        fill: none;
        stroke: #2a78d6;
        stroke-width: 1.5;
        opacity: 0.55;
      }
      .est-line {
        fill: none;
        stroke: #1baf7a;
        stroke-width: 2;
      }
      .est-dot {
        fill: #1baf7a;
      }
      .legend {
        display: flex;
        gap: 1.25rem;
        font-size: 0.85rem;
        margin-top: 0.5rem;
        justify-content: left;
      }
      .legend > span,
      .legend label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .sw {
        width: 14px;
        height: 14px;
        border-radius: 2px;
        flex-shrink: 0;
        margin-right: 0;
      }
      .legend input[type='checkbox'] {
        width: 14px;
        height: 14px;
        margin: 0;
        flex-shrink: 0;
      }
      .sw.truth {
        accent-color: #888;
      }
      .sw.meas {
        accent-color: #2a78d6;
      }
      .sw.est {
        accent-color: #1baf7a;
      }
      .confidence-input input {
        width: 3.5rem;
        margin: 0 0.25rem;
      }
      .label {
        font: 10px monospace;
        pointer-events: none;
      }
      .meas-label {
        fill: #2a78d6;
        opacity: 0.55;
      }
      .est-label {
        fill: #0f7a55;
        font-weight: bold;
      }
      .truth-label {
        fill: #888;
      }
      .toggle {
        cursor: pointer;
        user-select: none;
      }
      .label-check:checked {
        accent-color: green;
      }
      .ellipse {
        fill: #1baf7a;
        fill-opacity: 0.55;
        stroke: #1baf7a;
        stroke-opacity: 0.45;
        stroke-width: 1;
      }
      .est-arrow {
        stroke: #1baf7a;
        stroke-width: 1.5;
      }
      .est-arrow-head {
        fill: #1baf7a;
        opacity: 0.8;
      }
    `,
  ],
})
export class TrajectoryPlotComponent {
  readonly SIZE = 500;
  readonly PAD = 40;

  truth = input<Point2D[]>([]);
  measurements = input<Point2D[]>([]);
  estimates = input<Point2D[]>([]);
  withVelocity = input<boolean>(true);

  ifTruePoints = signal(true);
  ifMeasurements = signal(true);
  ifEstimates = signal(true);
  showLabels = signal(true);
  confidenceCheck = signal(true);
  showArrows = signal(true);
  connections = signal(true);

  /** Square bounds so the x and y axes share one scale (a true "map"). */
  private bounds = computed(() => {
    const t = this.truth();
    const pts = [...t, ...this.measurements(), ...this.estimates()];
    if (pts.length === 0) return { minX: 0, minY: 0, span: 1 };

    const xs = pts.map((p) => p.x),
      ys = pts.map((p) => p.y);
    const xxs = pts.map((p) => p.cov?.xx ?? 0),
      yys = pts.map((p) => p.cov?.yy ?? 0);
    const xx = Math.max(...xxs),
      yy = Math.max(...yys);

    const minX = Math.min(...xs) - Math.sqrt(this.k() * xx),
      maxX = Math.max(...xs) + Math.sqrt(this.k() * xx);
    const minY = Math.min(...ys) - Math.sqrt(this.k() * yy),
      maxY = Math.max(...ys) + Math.sqrt(this.k() * yy);
    const span = Math.max(maxX - minX, maxY - minY, 1e-9) * 1.15; // 15% margin
    return {
      minX: (minX + maxX) / 2 - span / 2,
      minY: (minY + maxY) / 2 - span / 2,
      span,
    };
  });

  sx = (x: number) => {
    const b = this.bounds();
    return this.PAD + ((x - b.minX) / b.span) * (this.SIZE - 2 * this.PAD);
  };

  sy = (y: number) => {
    const b = this.bounds();
    return this.SIZE - this.PAD - ((y - b.minY) / b.span) * (this.SIZE - 2 * this.PAD); // flip y
  };

  path = (pts: Point2D[]) => pts.map((p) => `${this.sx(p.x)},${this.sy(p.y)}`).join(' ');

  xTicks = computed(() => this.ticks(this.bounds().minX));
  yTicks = computed(() => this.ticks(this.bounds().minY));

  private ticks(min: number): number[] {
    const { span } = this.bounds();
    return Array.from({ length: 6 }, (_, i) => min + (span * i) / 5);
  }

  confidence = signal(0.95);
  confidencePct = computed(() => this.confidence() * 100);

  setConfidence(raw: string) {
    const v = parseFloat(raw);
    if (Number.isFinite(v)) this.confidence.set(v / 100); // ignore empty or invalid input while typing
  }

  private k = computed(() => -2 * Math.log(1 - this.confidence()));

  private pxPerUnit = computed(() => (this.SIZE - 2 * this.PAD) / this.bounds().span);

  arrow(p: Point2D): Arrow | null {
    if (p.vx == null || p.vy == null) return null;

    const x1 = this.sx(p.x);
    const endx = this.sx(p.x + p.vx);
    const y1 = this.sy(p.y);
    const endy = this.sy(p.y + p.vy);
    const length = Math.hypot(endx - x1, endy - y1);
    if (length < 1.5) return null; // effectively zero velocity
    const headLength = Math.min(7, length);
    const ux = (endx - x1) / length;
    const uy = (endy - y1) / length;
    const baseX = endx - ux * headLength;
    const baseY = endy - uy * headLength;

    return {
      x1,
      x2: baseX,
      y1,
      y2: baseY,
      head: `${endx},${endy} ${baseX - uy * 3.5},${baseY + ux * 3.5} ${baseX + uy * 3.5},${baseY - ux * 3.5}`,
    };
  }

  ellipse(p: Point2D) {
    if (!p.cov) return null;
    const { xx: a, xy: b, yy: c } = p.cov;

    const mid = (a + c) / 2;
    const diff = Math.sqrt(((a - c) / 2) ** 2 + b * b);
    const l1 = Math.max(mid + diff, 0);
    const l2 = Math.max(mid - diff, 0);

    const angle = 0.5 * Math.atan2(2 * b, a - c); // radians, in data space
    const px = this.pxPerUnit();

    return {
      cx: this.sx(p.x),
      cy: this.sy(p.y),
      rx: Math.sqrt(this.k() * l1) * px,
      ry: Math.sqrt(this.k() * l2) * px,
      deg: -(angle * 180) / Math.PI, // negative: SVG's y-axis points down
    };
  }

  readonly DOT_MAX = 3.5;
  readonly DOT_MIN = 1;
  readonly DOT_FULL_UNTIL = 20;

  dotRadius = computed(() => {
    const n = this.estimates().length;
    if (n <= this.DOT_FULL_UNTIL) return this.DOT_MAX;
    const r = this.DOT_MAX * Math.sqrt(this.DOT_FULL_UNTIL / n);
    return Math.max(r, this.DOT_MIN);
  });
}
