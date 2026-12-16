/** Turns the audio clock into beats, for the notes and the picture alike. All times are in seconds. */
export class BeatClock {
  private readonly bpm: number
  private readonly startedAt: number

  constructor(bpm: number, startedAt: number) {
    this.bpm = bpm
    this.startedAt = startedAt
  }

  beatAt(time: number): number {
    return ((time - this.startedAt) * this.bpm) / 60
  }

  timeOf(beat: number): number {
    return this.startedAt + (beat * 60) / this.bpm
  }
}

/**
 * Hands out each step of a pattern once, a little ahead of time. A late call (a throttled background tab)
 * skips the steps it missed instead of playing them all at once.
 */
export class StepScheduler {
  private next = 0
  private readonly clock: BeatClock
  private readonly stepBeats: number

  constructor(clock: BeatClock, stepBeats: number) {
    this.clock = clock
    this.stepBeats = stepBeats
  }

  due(now: number, lookahead: number): { step: number; time: number }[] {
    this.next = Math.max(this.next, Math.ceil(this.clock.beatAt(now) / this.stepBeats - 1e-6))
    const steps = []
    for (;;) {
      const time = this.clock.timeOf(this.next * this.stepBeats)
      if (time >= now + lookahead) return steps
      steps.push({ step: this.next++, time })
    }
  }
}
