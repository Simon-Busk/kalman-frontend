import { Component, computed, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MultivariateStepResult } from '../kalman2d/kalman2d.models';
import { MultivariateKalmanService } from '../kalman2d/multivariate.kalman.service';
import { HttpErrorResponse } from '@angular/common/http';
import { TrajectoryPlotComponent } from '../kalman2dVelocity/plot2d.velocity-component';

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

type State2D = Point2D & { vx: number; vy: number };

@Component({
  selector: 'app-simulation-demo',
  standalone: true,
  imports: [CommonModule, FormsModule, TrajectoryPlotComponent],
  templateUrl: '/multivariateSimulation.component.html',
  styleUrl: '/multivariateSimulation.component.css',
})
export class MultivariateSimulationComponent implements OnInit {
  // ── Config ───────────────────────────────────────────────────────────────
  variance = [2, 2];
  numberOfSimulations = 15;

  truePosition = [25, 25];
  trueVelocity = [1, 1];
  // ── Runtime ──────────────────────────────────────────────────────────────

  initialised = signal(false);
  loading = signal(false);
  error = '';
  fieldErrors = signal<Record<string, string>>({});
  history = signal<MultivariateStepResult[]>([]);
  truthHistory = signal<State2D[]>([]);

  // Helper functions to calculate errors.

  errorMeas(r: MultivariateStepResult) {
    return Math.hypot(
      r.measurement[0] - this.truthHistory()[r.step].x,
      r.measurement[1] - this.truthHistory()[r.step].y,
    );
  }

  errorEstPosition(r: MultivariateStepResult) {
    return Math.hypot(
      r.estimate[0] - this.truthHistory()[r.step].x,
      r.estimate[1] - this.truthHistory()[r.step].y,
    );
  }

  errorEstVelocity(r: MultivariateStepResult) {
    return Math.hypot(
      r.estimate[2] - this.truthHistory()[r.step].vx,
      r.estimate[3] - this.truthHistory()[r.step].vy,
    );
  }

  constructor(private multivariateKalman: MultivariateKalmanService) {}

  ngOnInit(): void {
    // Try to restore state if the user already has an active session
    this.loadState();
  }

  loadState() {
    const savedHistory = localStorage.getItem('2dsimulation');
    const truth = localStorage.getItem('truth');
    if (savedHistory && truth) {
      try {
        this.history.set(JSON.parse(savedHistory));
        this.truePosition = JSON.parse(truth)[0];
        this.trueVelocity = JSON.parse(truth)[1];
        this.numberOfSimulations = JSON.parse(truth)[2];
        this.computeTruthHistory();
        this.initialised.set(true);
      } catch {
        localStorage.removeItem('2dsimulation');
        localStorage.removeItem('truth');
        this.error = 'Failure in parsing the history from the local storage';
      }
    }
  }

  initialise() {
    this.loading.set(true);
    this.error = '';
    this.fieldErrors.set({});
    this.multivariateKalman
      .simulation(
        {
          startX: this.truePosition[0],
          startY: this.truePosition[1],
          velocityX: this.trueVelocity[0],
          velocityY: this.trueVelocity[1],
          varianceX: this.variance[0],
          varianceY: this.variance[1],
          numberOfMeasurements: this.numberOfSimulations,
        },
        '2dsimulation',
      )
      .subscribe({
        next: (s) => {
          this.history.set(s);
          this.initialised.set(true);
          this.loading.set(false);
          this.computeTruthHistory();
          localStorage.setItem('2dsimulation', JSON.stringify(this.history()));
          localStorage.setItem('truth', JSON.stringify([this.truePosition, this.trueVelocity, this.numberOfSimulations]));
        },
        error: (err: HttpErrorResponse) => {
          this.fieldErrors.set(err.error ?? {});
          this.error = `Initialisation failed: ${err.message}`;
          this.loading.set(false);
        },
      });
  }

  resetFilter() {
    this.initialised.set(false);
    this.history.set([]);
    localStorage.removeItem('2dsimulation');
    localStorage.removeItem('truth');
  }

  computeTruthHistory() {
    this.truthHistory.set([]);
    for (let i = 0; i <= this.numberOfSimulations; i++) {
      const state = {
        x: this.truePosition[0] + i * this.trueVelocity[0],
        y: this.truePosition[1] + i * this.trueVelocity[1],
        vx: this.trueVelocity[0],
        vy: this.trueVelocity[1],
        label: String(i),
      }
      this.truthHistory().push(state);
    }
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
    this.history().map((r) => ({
      x: r.estimate[0],
      y: r.estimate[1],
      vx: r.estimate[2],
      vy: r.estimate[3],
      label: String(r.step),
      cov: { xx: r.uncertainty[0][0], xy: r.uncertainty[0][1], yy: r.uncertainty[1][1] },
    })),
  );
}
