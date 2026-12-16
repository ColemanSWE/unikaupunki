import { BeatClock, StepScheduler } from './clock'
import { chordLevelFor, cutoffFor, SCORE, type Part, type PlaceName } from './score'

const LEVEL = 0.8
/** Long enough to hide a step in a gain, short enough to feel immediate. */
const FADE = 0.04
/** Walking changes the mix gradually already; this only smooths the steps between frames. */
const MIX_FADE = 0.08
const TICK_MS = 40
const LOOKAHEAD = 0.15
/** A hidden tab's timers run about once a second, so notes go out further ahead. */
const LOOKAHEAD_HIDDEN = 2.5

interface Stem {
  part: Part
  /** How much of this place you hear from where you stand. */
  level: GainNode
  filter: BiquadFilterNode
  chord: GainNode
}

/** The sound. Built once, from the visitor's first gesture; after that it's only muted and unmuted. */
export class AudioEngine {
  private readonly ctx = new AudioContext({ latencyHint: 'interactive' })
  private readonly master = this.ctx.createGain()
  private readonly stems: Record<PlaceName, Stem>
  private readonly pulse = this.ctx.createGain()
  private readonly clock = new BeatClock(SCORE.bpm, this.ctx.currentTime + 0.1)
  private readonly pulseSteps = new StepScheduler(this.clock, SCORE.pulse.beats)
  private readonly bellSteps = new StepScheduler(this.clock, 0.5)
  private readonly timer: ReturnType<typeof setInterval>

  constructor(disc: number, mix: Record<PlaceName, number>) {
    const { ctx, master, pulse } = this
    master.gain.value = 0
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 12, attack: 0.004, release: 0.2 })
    const room = new ConvolverNode(ctx, { buffer: this.roomImpulse(4.5) })
    const wet = new GainNode(ctx, { gain: 0.5 })
    pulse.connect(master)
    room.connect(wet).connect(master)
    master.connect(limiter).connect(ctx.destination)

    const stem = (name: PlaceName): Stem => {
      const part = SCORE.parts[name]
      const level = new GainNode(ctx, { gain: mix[name] })
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 3, frequency: cutoffFor(disc) })
      const chord = new GainNode(ctx, { gain: chordLevelFor(disc) })
      filter.connect(chord).connect(level)
      level.connect(master)
      level.connect(room)
      part.chord.forEach((hz, i) => this.addVoice(hz, i, filter))
      return { part, level, filter, chord }
    }
    this.stems = { shore: stem('shore'), hall: stem('hall') }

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
    for (const { filter, chord } of Object.values(this.stems)) {
      filter.frequency.setTargetAtTime(cutoffFor(disc), now, FADE)
      chord.gain.setTargetAtTime(chordLevelFor(disc), now, FADE)
    }
  }

  setMix(mix: Record<PlaceName, number>): void {
    for (const name of Object.keys(mix) as PlaceName[]) {
      this.stems[name].level.gain.setTargetAtTime(mix[name], this.ctx.currentTime, MIX_FADE)
    }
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
    const now = this.ctx.currentTime
    const ahead = document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD
    const { notes } = SCORE.pulse
    for (const { step, time } of this.pulseSteps.due(now, ahead)) this.playPulse(notes[step % notes.length], time)
    for (const { step, time } of this.bellSteps.due(now, ahead)) {
      for (const { part, level } of Object.values(this.stems)) {
        const hz = part.bells[step % part.bells.length]
        if (hz) this.playBell(hz, time, level)
      }
    }
  }

  /** Two sines a bell's odd interval apart, the upper one dying first. */
  private playBell(hz: number, time: number, to: AudioNode): void {
    for (const [ratio, peak, decay] of [[1, 0.07, 0.5], [2.76, 0.025, 0.16]]) {
      const osc = new OscillatorNode(this.ctx, { frequency: hz * ratio })
      const env = new GainNode(this.ctx, { gain: 0 })
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(peak, time + 0.004)
      env.gain.setTargetAtTime(0, time + 0.004, decay)
      osc.connect(env).connect(to)
      osc.start(time)
      osc.stop(time + decay * 7)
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
  private addVoice(hz: number, index: number, to: AudioNode): void {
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
    level.connect(to)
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
