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

  // Çıkış temizlik filtreleri (Yapay zeka modellerinden SONRA uygulanır ki modeller ham spektrumu net görsün)
  const postHighpass = ctx.createBiquadFilter();
  postHighpass.type = "highpass";
  postHighpass.frequency.value = initialMode === "AGGRESSIVE" ? 85 : 75;
  postHighpass.Q.value = 0.707;

  const postLowpass = ctx.createBiquadFilter();
  postLowpass.type = "lowpass";
  postLowpass.frequency.value = initialMode === "AGGRESSIVE" ? 11500 : 14000;
  postLowpass.Q.value = 0.707;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const rnnoiseStageGain = ctx.createGain();
  const singleStageGain = ctx.createGain();
  const neuralSum = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();

  let gtcrnNode: GtcrnWorkletNodeType | null = null;
  let rnnoiseNode: RnnoiseWorkletNodeType | null = null;
  let declickerNode: AudioWorkletNode | null = null;
  let thresholdDb = initialSensitivityDb;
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

  // Tek kanallı (mono) mikrofon işleme: stereo 2x yerine 1x CPU yükü!
  const monoSplitter = ctx.createChannelSplitter(1);
  src.connect(monoSplitter);

  try {
    const mod = await import("@sapphi-red/web-noise-suppressor");
    try {
      const [wasmBinary] = await Promise.all([
        getGtcrnWasm(),
        ctx.audioWorklet.addModule("/worklets/gtcrn/workletProcessor.js"),
      ]);
      gtcrnNode = new mod.GtcrnWorkletNode(ctx, {
        maxChannels: 1,
        wasmBinary,
      });
    } catch {
      gtcrnNode = null;
    }

    try {
      const [wasmBinary] = await Promise.all([
        getRnnoiseWasm(),
        ctx.audioWorklet.addModule("/worklets/rnnoise/workletProcessor.js"),
      ]);
      rnnoiseNode = new mod.RnnoiseWorkletNode(ctx, {
        maxChannels: 1,
        wasmBinary,
      });
    } catch {
      rnnoiseNode = null;
    }

    try {
      await ctx.audioWorklet.addModule("/worklets/declicker/workletProcessor.js");
      declickerNode = new AudioWorkletNode(ctx, "@satir-arasi/declicker", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions: {
          aggressive: initialMode === "AGGRESSIVE",
          thresholdDb: initialSensitivityDb,
        },
      });
    } catch {
      declickerNode = null;
    }
  } catch {
    // fallback if worklets unavailable
  }

  // Dry dalı (Kapalı mod için kesintisiz geçiş)
  monoSplitter.connect(dryGain);
  dryGain.connect(dest);

  // Çift katmanlı yapay zeka dalı: Ham ses -> GTCRN -> (Agresifte + RNNoise) -> 20ms Öngörülü Declicker -> Filtreler
  const stage1Out: AudioNode = gtcrnNode ? (monoSplitter.connect(gtcrnNode), gtcrnNode) : monoSplitter;

  if (rnnoiseNode) {
    stage1Out.connect(rnnoiseNode);
    rnnoiseNode.connect(rnnoiseStageGain);
    rnnoiseStageGain.connect(neuralSum);

    stage1Out.connect(singleStageGain);
    singleStageGain.connect(neuralSum);
  } else {
    stage1Out.connect(neuralSum);
  }

  const afterDeclick: AudioNode = declickerNode
    ? (neuralSum.connect(declickerNode), declickerNode)
    : neuralSum;

  afterDeclick.connect(postHighpass);
  postHighpass.connect(postLowpass);
  postLowpass.connect(analyser);
  postLowpass.connect(wetGain);
  wetGain.connect(dest);

  const applyMode = (mode: NoiseSuppressionMode) => {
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
      dryGain.gain.value = 0;
      wetGain.gain.value = 1;
      const isAggr = mode === "AGGRESSIVE";
      if (rnnoiseNode) {
        rnnoiseStageGain.gain.value = isAggr ? 1 : 0;
        singleStageGain.gain.value = isAggr ? 0 : 1;
      }
      postHighpass.frequency.value = isAggr ? 85 : 75;
      postLowpass.frequency.value = isAggr ? 11500 : 14000;
      declickerNode?.port.postMessage({
        aggressive: isAggr,
        thresholdDb,
      });
    }
  };

  applyMode(initialMode);

  return {
    stream: dest.stream,
    ctx,
    setMode: applyMode,
    setSensitivityDb: (db: number) => {
      thresholdDb = db;
      declickerNode?.port.postMessage({ thresholdDb: db });
    },
    getLevelDb: measureDb,
    destroy: () => {
      try {
        gtcrnNode?.destroy();
      } catch {}
      try {
        rnnoiseNode?.destroy();
      } catch {}
      try {
        declickerNode?.disconnect();
      } catch {}
      ctx.close().catch(() => {});
    },
  };
}
