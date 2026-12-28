// 立體書的聲音：全部即場合成，沒有音檔。iPhone 要由用戶按一下才准出聲，所以 unlock() 在按書那一刻叫
export class PopSound {
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null
  private roll: { gain: GainNode; low: BiquadFilterNode } | null = null

  unlock() {
    try {
      if (!this.ctx) {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        if (!C) return
        this.ctx = new C()
        this.out = this.ctx.createGain()
        this.out.gain.value = 0.9
        const lim = this.ctx.createDynamicsCompressor()
        this.out.connect(lim).connect(this.ctx.destination)
        const n = this.ctx.sampleRate * 2
        this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate)
        const d = this.noise.getChannelData(0)
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      /* 沒有聲音也照樣看 */
    }
  }

  /** 叮叮：電車的腳踏鐘，連敲兩下 */
  bell(vol = 1) {
    const c = this.ctx
    if (!c || !this.out) return
    for (const [k, t0] of [
      [1, 0],
      [0.86, 0.19],
    ]) {
      const t = c.currentTime + 0.01 + t0
      const hit = c.createGain()
      hit.gain.value = 0.2 * vol * k
      hit.connect(this.out)
      // 銅鐘的泛音：不是整數倍，高的先消失
      for (const [r, a, d] of [
        [1, 1, 1.5],
        [2.01, 0.55, 0.95],
        [2.83, 0.42, 0.6],
        [4.12, 0.3, 0.32],
        [5.6, 0.2, 0.16],
      ]) {
        const o = c.createOscillator()
        const g = c.createGain()
        o.frequency.value = 1180 * r * (k === 1 ? 1 : 1.004)
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(a, t + 0.002)
        g.gain.exponentialRampToValueAtTime(0.0008, t + d)
        o.connect(g).connect(hit)
        o.start(t)
        o.stop(t + d + 0.05)
      }
      this.puff(3200, 0.02, 0.1 * vol * k, t0)
    }
  }

  /** 紙聲：一下帶通雜音 */
  puff(freq: number, dur: number, vol: number, delay = 0, slide = 1) {
    const c = this.ctx
    if (!c || !this.out || !this.noise) return
    const t = c.currentTime + 0.01 + delay
    const s = c.createBufferSource()
    const f = c.createBiquadFilter()
    const g = c.createGain()
    s.buffer = this.noise
    f.type = 'bandpass'
    f.Q.value = 0.8
    f.frequency.setValueAtTime(freq, t)
    f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.3)
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur)
    s.connect(f).connect(g).connect(this.out)
    s.start(t, Math.random())
    s.stop(t + dur + 0.05)
  }

  /** 行車聲：低沉的轆轆聲，v = 0–1 跟着車速和遠近 */
  rolling(v: number) {
    const c = this.ctx
    if (!c || !this.out || !this.noise) return
    if (!this.roll) {
      if (v <= 0) return
      const s = c.createBufferSource()
      const low = c.createBiquadFilter()
      const gain = c.createGain()
      s.buffer = this.noise
      s.loop = true
      low.type = 'lowpass'
      low.frequency.value = 160
      gain.gain.value = 0
      s.connect(low).connect(gain).connect(this.out)
      s.start()
      this.roll = { gain, low }
    }
    this.roll.gain.gain.setTargetAtTime(v * 0.34, c.currentTime, 0.12)
    this.roll.low.frequency.setTargetAtTime(110 + v * 210, c.currentTime, 0.12)
  }

  /** 過路軌接縫：咯噔 */
  clack(vol: number) {
    this.puff(420, 0.06, 0.7 * vol)
    this.puff(360, 0.06, 0.55 * vol, 0.09)
  }

  pause(on: boolean) {
    if (!this.ctx) return
    ;(on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {})
  }

  close() {
    this.ctx?.close().catch(() => {})
    this.ctx = null // 之後再 unlock 就重新開一個
    this.roll = null
  }
}
