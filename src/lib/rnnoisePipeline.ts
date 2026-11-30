import type {
  GtcrnWorkletNode as GtcrnWorkletNodeType,
  RnnoiseWorkletNode as RnnoiseWorkletNodeType,
} from "@sapphi-red/web-noise-suppressor";

export type NoiseSuppressionMode = "AGGRESSIVE" | "NORMAL" | "OFF";

export interface DenoisedMicHandle {
  stream: MediaStream;
  ctx: AudioContext;
  setMode: (mode: NoiseSuppressionMode) => void;
  setSensitivityDb: (db: number) => void;
  getLevelDb: () => number;
  destroy: () => void;
}

let cachedGtcrnPromise: Promise<ArrayBuffer> | null = null;
let cachedRnnoisePromise: Promise<ArrayBuffer> | null = null;

async function getGtcrnWasm(): Promise<ArrayBuffer> {
  if (!cachedGtcrnPromise) {
    const { loadGtcrn } = await import("@sapphi-red/web-noise-suppressor");
    cachedGtcrnPromise = loadGtcrn({ url: "/worklets/gtcrn.wasm" }).catch(
      (err) => {
        cachedGtcrnPromise = null;
        throw err;
      }
    );
  }
  return cachedGtcrnPromise;
}

async function getRnnoiseWasm(): Promise<ArrayBuffer> {
  if (!cachedRnnoisePromise) {
    const { loadRnnoise } = await import("@sapphi-red/web-noise-suppressor");
    cachedRnnoisePromise = loadRnnoise({
      url: "/worklets/rnnoise.wasm",
      simdUrl: "/worklets/rnnoise_simd.wasm",
    }).catch((err) => {
      cachedRnnoisePromise = null;
      throw err;
    });
  }
  return cachedRnnoisePromise;
}

export async function createDenoisedMicPipeline(
  rawStream: MediaStream,
  initialMode: NoiseSuppressionMode = "AGGRESSIVE",
  initialSensitivityDb = -72
): Promise<DenoisedMicHandle> {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) {
    throw new Error("AudioContext not supported");
  }

  let ctx: AudioContext;
  try {
    ctx = new Ctor({ sampleRate: 48000 });
  } catch {
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") {
    await ctx.resume().catch(() => {});
  }
  if ((ctx.state as string) !== "running") {
    await ctx.close().catch(() => {});
    throw new Error("AudioContext not running");
  }

  const src = ctx.createMediaStreamSource(rawStream);
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = initialMode === "AGGRESSIVE" ? 95 : 75;
  highpass.Q.value = 0.7;

  // Cızırtıyı yükselten kompresör ve EQ boost kaldırıldı; sadece temiz kesim
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = initialMode === "AGGRESSIVE" ? 8500 : 12500;
  lowpass.Q.value = 0.7;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  const gateGain = ctx.createGain();
  gateGain.gain.value = 1;

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();

  let denoiserNode: GtcrnWorkletNodeType | RnnoiseWorkletNodeType | null = null;
  let currentMode: NoiseSuppressionMode = initialMode;
  let thresholdDb = initialSensitivityDb;
  let lastOpenAt = Date.now();
  const tdBuf = new Float32Array(analyser.fftSize);

  const measureDb = (): number => {
    analyser.getFloatTimeDomainData(tdBuf);
    let sum = 0;
    for (let i = 0; i < tdBuf.length; i++) {
      sum += tdBuf[i] * tdBuf[i];
    }
    const rms = Math.sqrt(sum / tdBuf.length);
    return rms > 1e-5 ? 20 * Math.log10(rms) : -90;
  };

  try {
    const mod = await import("@sapphi-red/web-noise-suppressor");
    try {
      const [wasmBinary] = await Promise.all([
        getGtcrnWasm(),
        ctx.audioWorklet.addModule("/worklets/gtcrn/workletProcessor.js"),
      ]);
      denoiserNode = new mod.GtcrnWorkletNode(ctx, {
        maxChannels: 2,
        wasmBinary,
      });
    } catch {
      const [wasmBinary] = await Promise.all([
        getRnnoiseWasm(),
        ctx.audioWorklet.addModule("/worklets/rnnoise/workletProcessor.js"),
      ]);
      denoiserNode = new mod.RnnoiseWorkletNode(ctx, {
        maxChannels: 2,
        wasmBinary,
      });
    }

    src.connect(dryGain);
    dryGain.connect(dest);

    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(denoiserNode);
    denoiserNode.connect(analyser);
    denoiserNode.connect(gateGain);
    gateGain.connect(wetGain);
    wetGain.connect(dest);
  } catch {
    src.connect(dryGain);
    dryGain.connect(dest);

    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(analyser);
    lowpass.connect(gateGain);
    gateGain.connect(wetGain);
    wetGain.connect(dest);
  }

  // Kullanıcı -80dB'den yüksek bir eşik seçtiyse (örn. -55dB), o eşiğin altını yumuşakça kısar
  const gateTimer = setInterval(() => {
    if (currentMode === "OFF" || thresholdDb <= -78) {
      gateGain.gain.value = 1;
      return;
    }
    const db = measureDb();
    const now = Date.now();
    if (db >= thresholdDb) {
      lastOpenAt = now;
      gateGain.gain.setTargetAtTime(1, ctx.currentTime, 0.01);
    } else if (now - lastOpenAt > 260) {
      gateGain.gain.setTargetAtTime(0.02, ctx.currentTime, 0.05);
    }
  }, 25);

  const applyMode = (mode: NoiseSuppressionMode) => {
    currentMode = mode;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    try {
      dryGain.gain.cancelScheduledValues(ctx.currentTime);
      wetGain.gain.cancelScheduledValues(ctx.currentTime);
    } catch {
      // ignore
    }
    if (mode === "OFF") {
      dryGain.gain.value = 1;
      wetGain.gain.value = 0;
    } else {
      highpass.frequency.value = mode === "AGGRESSIVE" ? 95 : 75;
      lowpass.frequency.value = mode === "AGGRESSIVE" ? 8500 : 12500;
      dryGain.gain.value = 0;
      wetGain.gain.value = 1;
    }
  };

  applyMode(initialMode);

  return {
    stream: dest.stream,
    ctx,
    setMode: applyMode,
    setSensitivityDb: (db: number) => {
      thresholdDb = db;
    },
    getLevelDb: measureDb,
    destroy: () => {
      clearInterval(gateTimer);
      try {
        denoiserNode?.destroy();
      } catch {
        // ignore
      }
      ctx.close().catch(() => {});
    },
  };
}
