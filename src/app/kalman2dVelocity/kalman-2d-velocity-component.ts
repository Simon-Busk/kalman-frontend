import { Component, computed, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MultivariateFilterState, MultivariateStepResult } from '../kalman2d/kalman2d.models';
import { MultivariateKalmanService } from '../kalman2d/multivariate.kalman.service';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { TrajectoryPlotComponent } from './plot2d.velocity-component';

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

type State2D = Point2D & {vx: number, vy: number};

@Component({
  selector: 'app-kalman-demo',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TrajectoryPlotComponent,
    TrajectoryPlotComponent,
  ],
  templateUrl: './kalman2d-velocity-component.html',
  styleUrl: '/kalman2d-velocity-component.css',
})
export class Kalman2dVelocityComponent implements OnInit {
  // ── Config ───────────────────────────────────────────────────────────────
  initialState = [25, 25, 1, 1];
  processNoise = [
    [0.01, 0, 0.01, 0],
    [0, 0.01, 0, 0.01],
    [0.01, 0, 0.1, 0],
    [0, 0.01, 0, 0.1],
  ];
  measurementNoise = [
    [2, 0],
    [0, 2],
  ];
  stateTransition = [
    [1, 0, 1, 0],
    [0, 1, 0, 1],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  observationModel = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
  ];
  initialUncertainty = [
    [2, 0, 0, 0],
    [0, 2, 0, 0],
    [0, 0, 5, 0],
    [0, 0, 0, 5],
  ];
  truePosition = [25, 25];
  trueVelocity = [1, 1];

  // ── Runtime ──────────────────────────────────────────────────────────────
  nextMeasurement = [
    this.truePosition[0] + this.trueVelocity[0],
    this.truePosition[1] + this.trueVelocity[1],
  ];
  initialised = signal(false);
  loading = signal(false);
  error = '';
  fieldErrors = signal<Record<string, string>>({});
  history = signal<MultivariateStepResult[]>([]);
  state = signal<MultivariateFilterState | null>(null);
  truthHistory = signal<State2D[]>([]);

  // Helper functions to calculate errors.

  errorMeas(r: MultivariateStepResult) {
    return Math.hypot(
      r.measurement[0] - this.truthHistory()[r.step - 1].x,
      r.measurement[1] - this.truthHistory()[r.step - 1].y,
    );
  }

  errorEstPosition(r: MultivariateStepResult) {
    return Math.hypot(
      r.estimate[0] - this.truthHistory()[r.step - 1].x,
      r.estimate[1] - this.truthHistory()[r.step - 1].y,
    );
  }

  errorEstVelocity(r: MultivariateStepResult) {
    return Math.hypot(
      r.estimate[2] - this.truthHistory()[r.step - 1].vx,
      r.estimate[3] - this.truthHistory()[r.step - 1].vy,
    );
  }

  constructor(private multivariateKalman: MultivariateKalmanService) {}

  ngOnInit(): void {
    // Try to restore state if the user already has an active session
    this.multivariateKalman.getState('2dvelocity').subscribe({
      next: (s) => {
        this.state.set(s);
        this.initialised.set(true);
        this.loadState();
      },
      error: () => {
        /* 409 = not initialised yet, that's fine */
        this.error = '';
        this.fieldErrors.set({});
      },
    });
  }

  loadState() {
    const savedHistory = localStorage.getItem('2dvelocityHistory');
    const savedTruth = localStorage.getItem('2dtruthHistory');
    if (savedHistory && savedTruth) {
      let history, truth;
      try {
        history = JSON.parse(savedHistory);
        truth = JSON.parse(savedTruth);
      } catch {
        localStorage.removeItem('2dvelocityHistory');
        localStorage.removeItem('2dtruthHistory');
        this.error =
          'Failure in parsing the history for 2d Kalman filter with velocity from the local storage';
        return;
      }
      this.history.set(history);
      this.truthHistory.set(truth);

      const last = truth.at(-1);
      if (last) {
        this.truePosition[0] = last.x;
        this.truePosition[1] = last.y;
        this.trueVelocity[0] = last.vx;
        this.trueVelocity[1] = last.vy;
        this.nextMeasurement[0] = last.vx + last.x;
        this.nextMeasurement[1] = last.vy + last.y;
      }
    }
  }

  initialise() {
    this.loading.set(true);
    this.error = '';
    this.fieldErrors.set({});
    this.multivariateKalman
      .init(
        {
          initialState: this.initialState,
          measurementNoise: this.measurementNoise,
          stateTransition: this.stateTransition,
          observationModel: this.observationModel,
          initialUncertainty: this.initialUncertainty,
          processNoise: this.processNoise,
        },
        '2dvelocity',
      )
      .subscribe({
        next: (s) => {
          this.state.set(s);
          this.initialised.set(true);
          this.loading.set(false);
          this.nextMeasurement = [...this.truePosition];
          this.history.set([]);
        },
        error: (err: HttpErrorResponse) => {
          this.fieldErrors.set(err.error ?? {});
          this.error = `Initialisation failed: ${err.message}`;
          this.loading.set(false);
        },
      });
  }

  sendStep() {
    if (this.nextMeasurement == null) return;
    this.loading.set(true);
    this.error = '';
    this.multivariateKalman.step({ measurement: this.nextMeasurement }, '2dvelocity').subscribe({
      next: (result) => {
        this.history.update((h) => [result, ...h]); // newest at the top
        this.state.set(result);
        this.loading.set(false);
        if (result.step > 1) {
          this.truePosition[0] += this.trueVelocity[0];
          this.truePosition[1] += this.trueVelocity[1];
        }
        this.truthHistory.update((h) => [
          ...h,
          {
            x: this.truePosition[0],
            y: this.truePosition[1],
            vx: this.trueVelocity[0],
            vy: this.trueVelocity[1],
          },
        ]);
        this.nextMeasurement[0] = this.truePosition[0] + this.trueVelocity[0];
        this.nextMeasurement[1] = this.truePosition[1] + this.trueVelocity[1];
        localStorage.setItem('2dvelocityHistory', JSON.stringify(this.history()));
        localStorage.setItem('2dtruthHistory', JSON.stringify(this.truthHistory()));
      },
      error: (err) => {
        this.error = `Step failed for 2d Kalman filter with velocity: ${err.message}`;
        this.loading.set(false);
      },
    });
  }

  resetFilter() {
    this.multivariateKalman.reset('2dvelocity').subscribe({
      next: () => {
        this.initialised.set(false);
        this.history.set([]);
        this.state.set(null);
        this.trueVelocity = [1, 1];
        this.truePosition = [25, 25];
        this.truthHistory.set([]);
        localStorage.removeItem('2dvelocityHistory');
        localStorage.removeItem('2dtruthHistory');
      },
      error: (err) => {
        this.error = `Reset failed for 2d Kalman filter with velocity: ${err.message}`;
      },
    });
  }

  // Helper functions for plotting.

  private ordered = computed(() => [...this.history()].reverse());

  measPoints = computed(() =>
    this.ordered().map((r) => ({
      x: r.measurement[0],
      y: r.measurement[1],
      label: String(r.step),
    })),
  );
  estPoints = computed(() =>
    this.ordered().map((r) => ({
      x: r.estimate[0],
      y: r.estimate[1],
      vx: r.estimate[2],
      vy: r.estimate[3],
      label: String(r.step),
      cov: { xx: r.uncertainty[0][0], xy: r.uncertainty[0][1], yy: r.uncertainty[1][1] },
    })),
  );
}
