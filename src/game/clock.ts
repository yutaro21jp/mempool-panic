/** Monotonic during a run; wall time catches device sleep where performance.now stops. */
export class RunClock {
  private readonly startMonotonic: number;
  private readonly startWall: number;
  private elapsed = 0;
  constructor(private readonly monotonic = () => performance.now(), private readonly wall = () => Date.now()) {
    this.startMonotonic = monotonic();
    this.startWall = wall();
  }
  read(): number {
    this.elapsed = Math.max(this.elapsed, this.monotonic() - this.startMonotonic, this.wall() - this.startWall);
    return Math.floor(this.elapsed);
  }
}
