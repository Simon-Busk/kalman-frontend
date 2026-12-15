import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div id="home">
      <h1>Kalman Filter Explorer</h1>

      <p>
        A Kalman filter estimates the state of a system, such as the position and velocity of a
        moving object, from noisy measurements. At every step, it predicts where the object should
        be, compares that prediction with a new measurement, and combines the two, trusting each in
        proportion to how uncertain it is. The result is an estimate that is smoother and more
        accurate than the measurements alone, together with a measure of how confident the filter
        is.
      </p>

      <p>This application lets you see that process step by step:</p>

      <ul>
        <li><a routerLink="/kalman">Basic filter</a> track a data point and see that the estimate converge towards the true value.</li>
        <li><a routerLink="/simulation">1D simulation</a> used if you dont have any measurement and still want to get a feeling of the 1D basic filter.</li>
        <li>
          <a routerLink="/2dkalman">Static 2D</a> track a position in the plane and watch the
          estimate converge on the true value.
        </li>
        <li>
          <a routerLink="/velocity">1D with velocity</a> follow position and velocity along a line,
          step by step.
        </li>
        <li>
          <a routerLink="/2dvelocity">2D with velocity</a> follow a moving object and see its
          estimated direction of motion.
        </li>
        <li><a routerLink="/2dsimulation">2D simulation</a> simulate data 2D measurements and see the filter estimate velocity and position.</li>
      </ul>

      <p>
        In every plot, you can compare the true value, the measurements and the Kalman estimate, and
        show the filter's uncertainty as a confidence interval or ellipse at a confidence level you
        choose. The data tables list the values behind each step.
      </p>

      <p class="note">
        The filter runs on a Java backend with a matrix library written from scratch for this
        project, including its own algorithms for matrix inversion, determinants and eigenvalues.
      </p>
    </div>
  `,
  styles: `
    #home {
      padding: 1rem;
      max-width: 1200px;
    }
    p, li {
      font-size: 1.5em;
    }
    .note {
      font-size: 0.9rem;
    }
  `,
})
export class HomeComponent {}
