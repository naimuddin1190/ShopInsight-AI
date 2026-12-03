// Microphone samples to 16 kHz, 16-bit PCM, sent in 40 ms pieces.
class Pcm extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.pos = 0; this.out = new Int16Array(640); this.n = 0; }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    for (; this.pos < x.length; this.pos += this.step) {
      const s = Math.max(-1, Math.min(1, x[Math.floor(this.pos)]));
      this.out[this.n++] = s * 32767;
      if (this.n === 640) { this.port.postMessage(this.out.slice().buffer); this.n = 0; }
    }
    this.pos -= x.length;
    return true;
  }
}
registerProcessor("pcm", Pcm);
