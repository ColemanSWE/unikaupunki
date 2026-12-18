import { BeatClock, StepScheduler } from './clock'
import {
  arrivalBeat,
  chordLevelFor,
  crossingsAt,
  cutoffFor,
  INVITED,
  marketAt,
  PANES,
  SCORE,
  snapsAt,
  TRANSIT,
  type Mode,
  type Part,
  type PlaceName,
} from './score'

const LEVEL = 0.8
/** Squared, so the slider's steps sound even instead of crowding at the quiet end. */
export const levelFor = (volume: number) => LEVEL * volume ** 2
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
  private readonly clock: BeatClock
  private readonly pulseSteps: StepScheduler
  private readonly bellSteps: StepScheduler
  /** For the panes. Tapping one sounds close and dry; a train ringing it goes through the room. */
  private readonly taps = this.ctx.createGain()
  private readonly noise = this.whiteNoise(1)
  private open: boolean[] = PANES.map(() => false)
  private inviting = false
  private pulled = false
  private disc: number
  private volume: number
  private muted = true
  /** The beat each kind of vehicle was last heard on, in each place. */
  private readonly heard = new Map<string, number>()
  private readonly timer: ReturnType<typeof setInterval>

  /** beat is where the picture has got to, so that the sound joins it there. volume is 0 to 1. */
  constructor(disc: number, mix: Record<PlaceName, number>, beat: number, volume: number) {
    const { ctx, master, pulse } = this
    this.volume = volume
    this.disc = disc
    this.clock = new BeatClock(SCORE.bpm, ctx.currentTime - (beat * 60) / SCORE.bpm)
    this.pulseSteps = new StepScheduler(this.clock, SCORE.pulse.beats)
    this.bellSteps = new StepScheduler(this.clock, 0.5)
    master.gain.value = 0
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 12, attack: 0.004, release: 0.2 })
    const room = new ConvolverNode(ctx, { buffer: this.roomImpulse(4.5) })
    const wet = new GainNode(ctx, { gain: 0.5 })
    pulse.connect(master)
    this.taps.gain.value = mix.sornainen
    this.taps.connect(master)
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
    this.stems = { sornainen: stem('sornainen'), hakaniemi: stem('hakaniemi'), senaatintori: stem('senaatintori') }

    this.timer = setInterval(() => this.schedule(), TICK_MS)
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  async play(): Promise<void> {
    this.muted = false
    await this.ctx.resume()
    if (!this.muted) this.master.gain.setTargetAtTime(levelFor(this.volume), this.ctx.currentTime, 0.25)
  }

  /** 0 to 1. Kept for later while muted. */
  setVolume(volume: number): void {
    this.volume = volume
    if (!this.muted) this.master.gain.setTargetAtTime(levelFor(volume), this.ctx.currentTime, FADE)
  }

  mute(): void {
    this.muted = true
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, FADE)
  }

  setDisc(disc: number): void {
    this.disc = disc
    const now = this.ctx.currentTime
    for (const { filter, chord } of Object.values(this.stems)) {
      filter.frequency.setTargetAtTime(cutoffFor(disc), now, FADE)
      chord.gain.setTargetAtTime(chordLevelFor(disc), now, FADE)
    }
  }

  /** inviting means the first train will lift one pane by itself, and ring it. */
  setPanes(open: boolean[], inviting: boolean): void {
    this.open = [...open]
    this.inviting = inviting
  }

  /** The awning's cord: pulled, it snaps on every bar. */
  setPulled(pulled: boolean): void {
    this.pulled = pulled
  }

  /** The awning opening or closing under your hand. */
  snap(): void {
    this.playCanvas(this.ctx.currentTime, 0.16, this.stems.hakaniemi.level)
  }

  /** What a pane sounds like under a finger. */
  tap(pane: number): void {
    this.playPorcelain(PANES[pane].hz, this.ctx.currentTime, 0.1, this.taps)
  }

  /**
   * A real vehicle has arrived in a place: it's heard there on the next beat, through that place's share of the mix, so
   * only from there or near a doorway into it. Nothing is kept for later while the sound is off.
   */
  arrive(place: PlaceName, mode: Mode): void {
    if (this.muted || this.ctx.state !== 'running') return
    const key = `${place} ${mode}`
    const beat = arrivalBeat(this.clock.beatAt(this.ctx.currentTime + LOOKAHEAD), this.heard.get(key))
    if (beat === undefined) return
    this.heard.set(key, beat)
    const time = this.clock.timeOf(beat)
    const to = this.stems[place].level
    const beats = (n: number) => (n * 60) / SCORE.bpm
    if (mode === 'tram') {
      for (let i = 0; i < TRANSIT.tram.strikes; i++) this.playGong(TRANSIT.tram.hz, time + beats(i / 2), to)
    } else if (mode === 'metro') {
      this.playMotor(TRANSIT.metro.from, TRANSIT.metro.to, time, beats(TRANSIT.metro.beats), to)
    } else if (mode === 'ferry') {
      this.playHorn(TRANSIT.ferry.hz, time, beats(TRANSIT.ferry.beats), to)
    } else {
      this.playSigh(time, beats(TRANSIT.bus.beats), to)
    }
  }

  setMix(mix: Record<PlaceName, number>): void {
    this.taps.gain.setTargetAtTime(mix.sornainen, this.ctx.currentTime, MIX_FADE)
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
      if (snapsAt(step / 2, this.pulled)) this.playCanvas(time, 0.2, this.stems.hakaniemi.level)
      const market = marketAt(step / 2, this.disc)
      for (const hz of market.trays) this.playWood(hz, time, 0.16 * market.loudness, this.stems.hakaniemi.level)
      if (market.page) this.playPage(time, 0.12 * market.loudness, this.stems.hakaniemi.level)
      if (market.click) this.playClick(time, 0.1 * market.loudness, this.stems.hakaniemi.level)
      for (const { pane, carriage, loudness } of crossingsAt(step / 2)) {
        if (!this.open[pane] && !(this.inviting && pane === INVITED && carriage === 0)) continue
        this.playPorcelain(PANES[pane].hz, time, 0.075 * loudness, this.stems.sornainen.level)
        this.playReed(PANES[pane].hz, time, 0.05 * loudness, this.stems.sornainen.level)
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

  /** A tram's gong under the driver's foot: a bright, uneven ring that hangs a while. */
  private playGong(hz: number, time: number, to: AudioNode): void {
    for (const [ratio, peak, decay] of [[1, 0.06, 0.55], [2.76, 0.03, 0.22], [5.4, 0.012, 0.08]]) {
      const osc = new OscillatorNode(this.ctx, { frequency: hz * ratio })
      const env = new GainNode(this.ctx, { gain: 0 })
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(peak, time + 0.002)
      env.gain.setTargetAtTime(0, time + 0.002, decay)
      osc.connect(env).connect(to)
      osc.start(time)
      osc.stop(time + decay * 8)
    }
  }

  /** A metro's motor pulling away: a soft whine that climbs as it gathers speed, then goes off into the tunnel. */
  private playMotor(from: number, to: number, time: number, length: number, out: AudioNode): void {
    const { ctx } = this
    const soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: to * 4, Q: 1.5 })
    const env = new GainNode(ctx, { gain: 0 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(0.045, time + length * 0.6)
    env.gain.setTargetAtTime(0, time + length, length * 0.4)
    soft.connect(env).connect(out)
    for (const [ratio, detune] of [[1, -4], [2, 5]]) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: from * ratio, detune })
      osc.frequency.setValueAtTime(from * ratio, time)
      osc.frequency.exponentialRampToValueAtTime(to * ratio, time + length)
      osc.connect(soft)
      osc.start(time)
      osc.stop(time + length * 3.5)
    }
  }

  /** A ship's horn a long way off: two reedy notes, slow to start and slow to go. */
  private playHorn(notes: number[], time: number, length: number, to: AudioNode): void {
    const { ctx } = this
    const soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 650, Q: 0.7 })
    const env = new GainNode(ctx, { gain: 0 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(0.05, time + 0.25)
    env.gain.setValueAtTime(0.05, time + length)
    env.gain.setTargetAtTime(0, time + length, 0.35)
    soft.connect(env).connect(to)
    for (const hz of notes) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hz, detune: hz > 200 ? 3 : -3 })
      osc.connect(soft)
      osc.start(time)
      osc.stop(time + length + 2.5)
    }
  }

  /** A bus kneeling at the kerb: air let out, falling as it goes. */
  private playSigh(time: number, length: number, to: AudioNode): void {
    const { ctx } = this
    const noise = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true })
    const tone = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 2400, Q: 0.9 })
    tone.frequency.setValueAtTime(2400, time)
    tone.frequency.exponentialRampToValueAtTime(500, time + length)
    const env = new GainNode(ctx, { gain: 0 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(0.07, time + 0.03)
    env.gain.setTargetAtTime(0, time + 0.03, length * 0.35)
    noise.connect(tone).connect(env).connect(to)
    noise.start(time, Math.random() * 0.5)
    noise.stop(time + length * 2.5)
  }

  /** A tap on a cup: a few thin partials, none of them in tune with each other, the high ones gone at once. */
  private playPorcelain(hz: number, time: number, peak: number, to: AudioNode): void {
    for (const [ratio, share, decay] of [[1, 1, 0.34], [2.32, 0.4, 0.12], [4.25, 0.22, 0.05], [6.63, 0.12, 0.025]]) {
      const osc = new OscillatorNode(this.ctx, { frequency: hz * ratio })
      const env = new GainNode(this.ctx, { gain: 0 })
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(peak * share, time + 0.002)
      env.gain.setTargetAtTime(0, time + 0.002, decay)
      osc.connect(env).connect(to)
      osc.start(time)
      osc.stop(time + decay * 8)
    }
  }

  /** Heavy cloth pulled tight: a crack of noise, with a soft thump under it. */
  private playCanvas(time: number, peak: number, to: AudioNode): void {
    const { ctx } = this
    for (const [type, frequency, share, decay] of [['bandpass', 1900, 1, 0.035], ['lowpass', 260, 1.6, 0.09]] as const) {
      const noise = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true })
      const tone = new BiquadFilterNode(ctx, { type, frequency, Q: 0.8 })
      const env = new GainNode(ctx, { gain: 0 })
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(peak * share, time + 0.003)
      env.gain.setTargetAtTime(0, time + 0.003, decay)
      noise.connect(tone).connect(env).connect(to)
      noise.start(time, Math.random() * 0.5)
      noise.stop(time + decay * 8)
    }
  }

  /** A wooden tray knocking home: a hollow note with a click on its front, gone in a moment. */
  private playWood(hz: number, time: number, peak: number, to: AudioNode): void {
    for (const [ratio, share, decay] of [[1, 1, 0.09], [3.9, 0.35, 0.025], [9.2, 0.12, 0.008]]) {
      const osc = new OscillatorNode(this.ctx, { frequency: hz * ratio })
      const env = new GainNode(this.ctx, { gain: 0 })
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(peak * share, time + 0.001)
      env.gain.setTargetAtTime(0, time + 0.001, decay)
      osc.connect(env).connect(to)
      osc.start(time)
      osc.stop(time + decay * 8)
    }
  }

  /** A page turning: a breath of noise that brightens as it goes over. */
  private playPage(time: number, peak: number, to: AudioNode): void {
    const { ctx } = this
    const noise = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true })
    const tone = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 700, Q: 0.7 })
    tone.frequency.setValueAtTime(700, time)
    tone.frequency.exponentialRampToValueAtTime(3800, time + 0.45)
    const env = new GainNode(ctx, { gain: 0 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(peak, time + 0.22)
    env.gain.setTargetAtTime(0, time + 0.3, 0.09)
    noise.connect(tone).connect(env).connect(to)
    noise.start(time, Math.random() * 0.5)
    noise.stop(time + 1.2)
  }

  /** A brass joint snapping open. */
  private playClick(time: number, peak: number, to: AudioNode): void {
    const { ctx } = this
    const noise = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true })
    const tone = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 3200, Q: 0.7 })
    const env = new GainNode(ctx, { gain: 0 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(peak, time + 0.0008)
    env.gain.setTargetAtTime(0, time + 0.0008, 0.006)
    noise.connect(tone).connect(env).connect(to)
    noise.start(time, Math.random() * 0.5)
    noise.stop(time + 0.06)
  }

  /** Air through a gap, the way an accordion does it. */
  private playReed(hz: number, time: number, peak: number, to: AudioNode): void {
    const env = new GainNode(this.ctx, { gain: 0 })
    const soft = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: hz * 3 })
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(peak, time + 0.07)
    env.gain.setTargetAtTime(0, time + 0.12, 0.42)
    soft.connect(env).connect(to)
    for (const detune of [-6, 5]) {
      const osc = new OscillatorNode(this.ctx, { type: 'triangle', frequency: hz, detune })
      osc.connect(soft)
      osc.start(time)
      osc.stop(time + 3.2)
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

  private whiteNoise(seconds: number): AudioBuffer {
    const { sampleRate } = this.ctx
    const buffer = new AudioBuffer({ length: Math.floor(seconds * sampleRate), sampleRate })
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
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
