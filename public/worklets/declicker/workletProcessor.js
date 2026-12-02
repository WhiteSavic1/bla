// 20ms Öngörülü (Lookahead) Fare & Klavye Tık Kesici + Konuşma Bandı Kapısı
// Gerçek zamanlı ses iş parçacığında (48 kHz) örnek bazında çalışır.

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

    // Basit tek kutuplu alçak geçiren (~1100 Hz konuşma gövdesi) ve yüksek geçiren (~2600 Hz tık bandı)
    this.lpVoice = 0;
    this.lpMid = 0;
    this.voiceEnv = 0;
    this.clickBandEnv = 0;

    // Sürekli konuşma sayacı (örnek cinsinden) ve kapı kazancı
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

    const autoFloor = this.aggressive ? 0.0022 : 0.0005; // ~ -53 dB agresif taban
    const gateThresh = this.manualGate ? this.thresholdLin : autoFloor;
    const minVoiceSamples = this.aggressive ? 1536 : 768; // ~32ms (tık <25ms elenir, konuşma 20ms öngörüyle kesilmez)
    const holdMax = 11520; // ~240ms konuşma tutma süresi

    for (let i = 0; i < n; i++) {
      const xL = inL[i];
      const xR = inR[i];
      const mono = 0.5 * (xL + xR);
      const absX = Math.abs(mono);

      // 1) Konuşma bandı (~150-1200 Hz) ve Tık bandı (>2500 Hz) ayrımı
      this.lpVoice += 0.14 * (mono - this.lpVoice); // ~1150 Hz LP
      this.lpMid += 0.30 * (mono - this.lpMid);     // ~2600 Hz LP
      const highClick = mono - this.lpMid;          // >2600 Hz keskin tık enerjisi

      this.voiceEnv += 0.004 * (Math.abs(this.lpVoice) - this.voiceEnv);
      this.clickBandEnv += 0.02 * (Math.abs(highClick) - this.clickBandEnv);

      // 2) Konuşma esnasında bile anlık mekanik fare/klavye darbesini (transient) yakala
      const slew = Math.abs(mono - this.prevSample);
      this.prevSample = mono;
      this.fastEnv += (absX > this.fastEnv ? 0.25 : 0.015) * (absX - this.fastEnv);
      this.slowEnv += 0.0008 * (absX - this.slowEnv);
      this.slewEnv += (slew > this.slewEnv ? 0.35 : 0.02) * (slew - this.slewEnv);

      // Keskin darbe: hızlı zarf yavaş zarfın katbekat üstündeyse VE tiz/slew baskınsa
      const refEnv = Math.max(this.slowEnv, 0.0008);
      const isSharpClick =
        this.aggressive &&
        this.fastEnv > refEnv * 2.6 &&
        (this.slewEnv > this.voiceEnv * 0.85 || this.clickBandEnv > this.voiceEnv * 0.9);

      const targetDeclick = isSharpClick
        ? Math.max(0.04, refEnv / (this.fastEnv + 1e-6))
        : 1.0;
      this.declickGain +=
        (targetDeclick < this.declickGain ? 0.45 : 0.012) *
        (targetDeclick - this.declickGain);

      // Tık bastırılmış anlık örnekleri öngörü (lookahead) halkasına yaz
      const cleanedL = xL * this.declickGain;
      const cleanedR = xR * this.declickGain;

      const delayedL = this.ringL[this.idx];
      const delayedR = this.ringR[this.idx];
      this.ringL[this.idx] = cleanedL;
      this.ringR[this.idx] = cleanedR;
      this.idx = (this.idx + 1) % this.lookahead;

      // 3) Öngörülü Konuşma Kapısı: Yalnızca gerçek vokal gövdesi sürdüğünde açılır
      const isVocalFrame =
        this.voiceEnv >= gateThresh &&
        this.voiceEnv * 1.35 >= this.clickBandEnv &&
        !isSharpClick;

      if (isVocalFrame) {
        this.sustainedVoiceSamples++;
        if (this.sustainedVoiceSamples >= minVoiceSamples) {
          this.holdSamples = holdMax;
        }
      } else {
        this.sustainedVoiceSamples = Math.max(0, this.sustainedVoiceSamples - 2);
        if (this.holdSamples > 0) {
          this.holdSamples--;
        }
      }

      const gateOpen =
        !this.aggressive && !this.manualGate
          ? true
          : this.holdSamples > 0 || this.sustainedVoiceSamples >= minVoiceSamples;
      const targetGate = gateOpen ? 1.0 : 0.0;
      // 20ms gecikmeli ses henüz çıkmadan kapı yumuşakça açılır -> kelime başı yutulmaz!
      this.gateGain +=
        (targetGate > this.gateGain ? 0.008 : 0.0018) *
        (targetGate - this.gateGain);

      outL[i] = delayedL * this.gateGain;
      if (outR) outR[i] = delayedR * this.gateGain;
    }

    return true;
  }
}

registerProcessor("@satir-arasi/declicker", DeclickerProcessor);
