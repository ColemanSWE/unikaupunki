import { BeatClock, StepScheduler } from './clock'
import { chordLevelFor, cutoffFor, SCORE } from './score'

const LEVEL = 0.8
/** Long enough to hide a step in a gain, short enough to feel immediate. */
const FADE = 0.04
const TICK_MS = 40
const LOOKAHEAD = 0.15
/** A hidden tab's timers run about once a second, so notes go out further ahead. */
const LOOKAHEAD_HIDDEN = 2.5

/** The sound. Built once, from the visitor's first gesture; after that it's only muted and unmuted. */
export class AudioEngine {
  private readonly ctx = new AudioContext({ latencyHint: 'interactive' })
  private readonly master = this.ctx.createGain()
  private readonly filter = new BiquadFilterNode(this.ctx, { type: 'lowpass', Q: 3 })
  private readonly chord = this.ctx.createGain()
  private readonly pulse = this.ctx.createGain()
  private readonly clock = new BeatClock(SCORE.bpm, this.ctx.currentTime + 0.1)
  private readonly steps = new StepScheduler(this.clock, SCORE.pulse.beats)
  private readonly timer: ReturnType<typeof setInterval>

  constructor(disc: number) {
    const { ctx, master, filter, chord, pulse } = this
    master.gain.value = 0
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 12, attack: 0.004, release: 0.2 })
    const room = new ConvolverNode(ctx, { buffer: this.roomImpulse(4.5) })
    const wet = new GainNode(ctx, { gain: 0.5 })
    chord.connect(master)
    chord.connect(room)
    pulse.connect(master)
    room.connect(wet).connect(master)
    master.connect(limiter).connect(ctx.destination)

    filter.frequency.value = cutoffFor(disc)
    chord.gain.value = chordLevelFor(disc)
    filter.connect(chord)
    SCORE.chord.forEach((hz, i) => this.addVoice(hz, i))

    this.timer = setInterval(() => this.schedule(), TICK_MS)
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  async play(): Promise<void> {
    await this.ctx.resume()
    this.master.gain.setTargetAtTime(LEVEL, this.ctx.currentTime, 0.25)
  }

  mute(): void {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, FADE)
  }

  setDisc(disc: number): void {
    const now = this.ctx.currentTime
    this.filter.frequency.setTargetAtTime(cutoffFor(disc), now, FADE)
    this.chord.gain.setTargetAtTime(chordLevelFor(disc), now, FADE)
  }

  /** The beat the visitor is hearing now, so the picture can follow it. */
  beat(): number {
    return this.clock.beatAt(this.ctx.currentTime - (this.ctx.outputLatency || 0))
  }

  dispose(): void {
    clearInterval(this.timer)
    document.removeEventListener('visibilitychange', this.onVisibility)
    void this.ctx.close()
  }

  private onVisibility = () => {
    this.schedule()
    // iOS interrupts the context for a call or another app and doesn't always bring it back.
    if (!document.hidden && this.ctx.state !== 'running') void this.ctx.resume()
  }

  private schedule(): void {
    if (this.ctx.state !== 'running') return
    const { notes } = SCORE.pulse
    for (const { step, time } of this.steps.due(this.ctx.currentTime, document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD)) {
      this.playPulse(notes[step % notes.length], time)
    }
  }

  private playPulse(hz: number, time: number): void {
    const osc = new OscillatorNode(this.ctx, { type: 'sine', frequency: hz })
    const env = new GainNode(this.ctx, { gain: 0 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(0.3, time + 0.015)
    env.gain.setTargetAtTime(0, time + 0.015, 0.35)
    osc.connect(env).connect(this.pulse)
    osc.start(time)
    osc.stop(time + 2.5)
  }

  /** Two detuned saws whose level drifts on its own slow cycle, so the held chord never quite repeats. */
  private addVoice(hz: number, index: number): void {
    const { ctx } = this
    const level = new GainNode(ctx, { gain: 0.11 })
    const drift = new OscillatorNode(ctx, { frequency: 1 / (11 + index * 2.7) })
    const depth = new GainNode(ctx, { gain: 0.05 })
    drift.connect(depth).connect(level.gain)
    drift.start()
    for (const detune of [-5, 4]) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hz, detune: detune + index })
      osc.connect(level)
      osc.start()
    }
    level.connect(this.filter)
  }

  /** A plain hall made from decaying noise. */
  private roomImpulse(seconds: number): AudioBuffer {
    const { sampleRate } = this.ctx
    const buffer = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(seconds * sampleRate), sampleRate })
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
    }
    return buffer
  }
}
