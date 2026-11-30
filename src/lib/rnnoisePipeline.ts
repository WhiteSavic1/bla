import type {
  GtcrnWorkletNode as GtcrnWorkletNodeType,
  RnnoiseWorkletNode as RnnoiseWorkletNodeType,
} from "@sapphi-red/web-noise-suppressor";

export type NoiseSuppressionMode = "AGGRESSIVE" | "NORMAL" | "OFF";

export interface DenoisedMicHandle {
  stream: MediaStream;
  ctx: AudioContext;
  setMode: (mode: NoiseSuppressionMode) => void;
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
  initialMode: NoiseSuppressionMode = "AGGRESSIVE"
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
  highpass.frequency.value = initialMode === "AGGRESSIVE" ? 85 : 70;
  highpass.Q.value = 0.7;

  // Sesin toklaşmaması için üst frekansları açık tut (11kHz / 14kHz) + netlik EQ
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = initialMode === "AGGRESSIVE" ? 11000 : 14000;
  lowpass.Q.value = 0.7;

  const clarityEq = ctx.createBiquadFilter();
  clarityEq.type = "peaking";
  clarityEq.frequency.value = 3200;
  clarityEq.Q.value = 1.0;
  clarityEq.gain.value = 2.5;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 22;
  compressor.ratio.value = 2.5;
  compressor.attack.value = 0.006;
  compressor.release.value = 0.16;

  const makeupGain = ctx.createGain();
  makeupGain.gain.value = 1.15;

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();

  let denoiserNode: GtcrnWorkletNodeType | RnnoiseWorkletNodeType | null = null;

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
    denoiserNode.connect(clarityEq);
    clarityEq.connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(wetGain);
    wetGain.connect(dest);
  } catch {
    src.connect(dryGain);
    dryGain.connect(dest);

    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(clarityEq);
    clarityEq.connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(wetGain);
    wetGain.connect(dest);
  }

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
      highpass.frequency.value = mode === "AGGRESSIVE" ? 85 : 70;
      lowpass.frequency.value = mode === "AGGRESSIVE" ? 11000 : 14000;
      dryGain.gain.value = 0;
      wetGain.gain.value = 1;
    }
  };

  applyMode(initialMode);

  return {
    stream: dest.stream,
    ctx,
    setMode: applyMode,
    destroy: () => {
      try {
        denoiserNode?.destroy();
      } catch {
        // ignore
      }
      ctx.close().catch(() => {});
    },
  };
}
