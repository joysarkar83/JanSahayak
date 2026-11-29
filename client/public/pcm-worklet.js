const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 16000; // 1 second at 16 kHz

class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sampleBuffer = [];
    this.levelCounter = 0;
    this.paused = false;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'flush') {
        this.flushRemaining();
      } else if (msg.type === 'reset') {
        this.sampleBuffer = [];
        this.levelCounter = 0;
      } else if (msg.type === 'pause') {
        this.paused = Boolean(msg.paused);
        if (this.paused) {
          this.sampleBuffer = [];
        }
      }
    };
  }

  flushRemaining() {
    if (this.sampleBuffer.length === 0) {
      this.port.postMessage({ type: 'flushed', sent: false });
      return;
    }
    const padded = new Int16Array(CHUNK_SAMPLES);
    const len = Math.min(this.sampleBuffer.length, CHUNK_SAMPLES);
    for (let i = 0; i < len; i++) {
      padded[i] = this.sampleBuffer[i];
    }
    this.sampleBuffer = [];
    this.port.postMessage(
      { type: 'chunk', pcm: padded.buffer, rms: 0 },
      [padded.buffer]
    );
    this.port.postMessage({ type: 'flushed', sent: true });
  }

  process(inputs) {
    if (this.paused) {
      return true;
    }

    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / channel.length);

    this.levelCounter++;
    if (this.levelCounter >= 10) {
      this.levelCounter = 0;
      this.port.postMessage({ type: 'level', rms });
    }

    // Linear-interpolation resample from AudioContext sampleRate to 16000 Hz
    const ratio = sampleRate / TARGET_SAMPLE_RATE;
    const outputCount = Math.max(1, Math.floor(channel.length / ratio));
    for (let i = 0; i < outputCount; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(idx0 + 1, channel.length - 1);
      const frac = srcIdx - idx0;
      const sample = channel[idx0] * (1 - frac) + channel[idx1] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      this.sampleBuffer.push(int16);
    }

    while (this.sampleBuffer.length >= CHUNK_SAMPLES) {
      const chunk = new Int16Array(CHUNK_SAMPLES);
      for (let i = 0; i < CHUNK_SAMPLES; i++) {
        chunk[i] = this.sampleBuffer[i];
      }
      this.sampleBuffer = this.sampleBuffer.slice(CHUNK_SAMPLES);
      this.port.postMessage(
        { type: 'chunk', pcm: chunk.buffer, rms },
        [chunk.buffer]
      );
    }

    return true;
  }
}

registerProcessor('pcm-16k-processor', Pcm16kProcessor);
