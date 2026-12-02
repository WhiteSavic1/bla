// 20ms Öngörülü (Lookahead) Fare & Klavye Tık Kesici + Doğal Konuşma Bandı Kapısı
// Gerçek zamanlı ses iş parçacığında (48 kHz) örnek bazında sıfır cızırtı ile çalışır.

class DeclickerProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.aggressive = opts.aggressive !== false;
    this.thresholdLin = this.dbToLin(opts.thresholdDb ?? -72);
    this.manualGate = (opts.thresholdDb ?? -72) > -78;

    // 20 ms öngörü tamponu (48000 * 0.02 = 960 örnek)
    this.lookahead = 960;
    this.ringL = new Float32Array(this.lookahead);
    this.ringR = new Float32Array(this.lookahead);
    this.idx = 0;

    // Zarf ve bant izleyicileri
    this.fastEnv = 0;
    this.slowEnv = 0.0001;
    this.prevSample = 0;
    this.slewEnv = 0;

    // Basit tek kutuplu alçak geçiren (~1150 Hz konuşma gövdesi) ve yüksek geçiren (~2600 Hz tık bandı)
    this.lpVoice = 0;
    this.lpMid = 0;
    this.voiceEnv = 0;
    this.clickBandEnv = 0;

    // Sürekli konuşma sayacı (örnek cinsinden) ve yumuşak kazançlar
    this.sustainedVoiceSamples = 0;
    this.holdSamples = 0;
    this.gateGain = 0.0;
    this.declickGain = 1.0;

    this.port.onmessage = (ev) => {
      const d = ev.data || {};
      if (typeof d.aggressive === "boolean") {
        this.aggressive = d.aggressive;
      }
      if (typeof d.thresholdDb === "number") {
        this.manualGate = d.thresholdDb > -78;
        this.thresholdLin = this.dbToLin(d.thresholdDb);
      }
    };
  }

  dbToLin(db) {
    return Math.pow(10, db / 20);
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output || output.length === 0) {
      return true;
    }

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;
    const n = inL.length;

    // Konuşmayı bastırmayan daha duyarlı eşik (-58 dB civarı) ve daha doğal 340 ms tutma süresi
    const autoFloor = this.aggressive ? 0.0012 : 0.0004;
    const gateThresh = this.manualGate ? this.thresholdLin : autoFloor;
    const minVoiceSamples = this.aggressive ? 1152 : 640; // ~24ms (tık <20ms elenir, ses başı kesilmez)
    const holdMax = 16320; // ~340ms doğal kelime arası tutma süresi

    for (let i = 0; i < n; i++) {
      const xL = inL[i];
      const xR = inR[i];
      const mono = 0.5 * (xL + xR);
      const absX = Math.abs(mono);

      // 1) Konuşma bandı (~150-1200 Hz) ve Tık bandı (>2600 Hz) ayrımı
      this.lpVoice += 0.14 * (mono - this.lpVoice);
      this.lpMid += 0.30 * (mono - this.lpMid);
      const highClick = mono - this.lpMid;

      this.voiceEnv += 0.004 * (Math.abs(this.lpVoice) - this.voiceEnv);
      this.clickBandEnv += 0.02 * (Math.abs(highClick) - this.clickBandEnv);

      // 2) Anlık mekanik fare/klavye darbesini yakala (konuşmadaki 's/t/k' harflerini bozmadan)
      const slew = Math.abs(mono - this.prevSample);
      this.prevSample = mono;
      this.fastEnv += (absX > this.fastEnv ? 0.18 : 0.015) * (absX - this.fastEnv);
      this.slowEnv += 0.0012 * (absX - this.slowEnv);
      this.slewEnv += (slew > this.slewEnv ? 0.22 : 0.02) * (slew - this.slewEnv);

      const refEnv = Math.max(this.slowEnv, 0.001);
      const isSharpClick =
        this.aggressive &&
        this.fastEnv > refEnv * 3.8 &&
        this.clickBandEnv > this.voiceEnv * 1.45 &&
        this.slewEnv > this.voiceEnv * 1.25;

      // Yumuşak tık bastırma: ani 0.45 düşüş yerine ~2ms yumuşak zarf (cızırtı/patlama yapmaz)
      const targetDeclick = isSharpClick
        ? Math.max(0.18, refEnv / (this.fastEnv + 1e-6))
        : 1.0;
      this.declickGain +=
        (targetDeclick < this.declickGain ? 0.045 : 0.008) *
        (targetDeclick - this.declickGain);

      const cleanedL = xL * this.declickGain;
      const cleanedR = xR * this.declickGain;

      const delayedL = this.ringL[this.idx];
      const delayedR = this.ringR[this.idx];
      this.ringL[this.idx] = cleanedL;
      this.ringR[this.idx] = cleanedR;
      this.idx = (this.idx + 1) % this.lookahead;

      // 3) Öngörülü Konuşma Kapısı
      const isVocalFrame =
        this.voiceEnv >= gateThresh &&
        this.voiceEnv * 1.6 >= this.clickBandEnv &&
        !isSharpClick;

      if (isVocalFrame) {
        this.sustainedVoiceSamples++;
        if (this.sustainedVoiceSamples >= minVoiceSamples) {
          this.holdSamples = holdMax;
        }
      } else {
        this.sustainedVoiceSamples = Math.max(0, this.sustainedVoiceSamples - 1);
        if (this.holdSamples > 0) {
          this.holdSamples--;
        }
      }

      const gateOpen =
        !this.aggressive && !this.manualGate
          ? true
          : this.holdSamples > 0 || this.sustainedVoiceSamples >= minVoiceSamples;
      const targetGate = gateOpen ? 1.0 : 0.0;
      this.gateGain +=
        (targetGate > this.gateGain ? 0.006 : 0.0012) *
        (targetGate - this.gateGain);

      // Hafif telafi kazancı (+1.8 dB) + yumuşak koruma (clipping önleyici)
      let yL = delayedL * this.gateGain * 1.22;
      let yR = delayedR * this.gateGain * 1.22;
      if (yL > 0.96 || yL < -0.96) yL = Math.tanh(yL);
      if (yR > 0.96 || yR < -0.96) yR = Math.tanh(yR);

      outL[i] = yL;
      if (outR) outR[i] = yR;
    }

    return true;
  }
}

registerProcessor("@satir-arasi/declicker", DeclickerProcessor);
