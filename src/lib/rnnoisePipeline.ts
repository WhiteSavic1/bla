import type {
  GtcrnWorkletNode as GtcrnWorkletNodeType,
  NoiseGateWorkletNode as NoiseGateWorkletNodeType,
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
  highpass.frequency.value = initialMode === "AGGRESSIVE" ? 110 : 85;
  highpass.Q.value = 0.7;

  // Konuşma netliğini koruyup klavye/tiz cızırtıyı yumuşatan hafif lowpass
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = initialMode === "AGGRESSIVE" ? 6500 : 10000;
  lowpass.Q.value = 0.7;

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();

  let denoiserNode: GtcrnWorkletNodeType | RnnoiseWorkletNodeType | null = null;
  let gateAggressive: NoiseGateWorkletNodeType | null = null;
  let gateNormal: NoiseGateWorkletNodeType | null = null;
  let activeGate: NoiseGateWorkletNodeType | null = null;

  try {
    const mod = await import("@sapphi-red/web-noise-suppressor");
    try {
      const [wasmBinary] = await Promise.all([
        getGtcrnWasm(),
        ctx.audioWorklet.addModule("/worklets/gtcrn/workletProcessor.js"),
        ctx.audioWorklet.addModule("/worklets/noiseGate/workletProcessor.js"),
      ]);
      denoiserNode = new mod.GtcrnWorkletNode(ctx, {
        maxChannels: 1,
        wasmBinary,
      });
    } catch {
      const [wasmBinary] = await Promise.all([
        getRnnoiseWasm(),
        ctx.audioWorklet.addModule("/worklets/rnnoise/workletProcessor.js"),
        ctx.audioWorklet.addModule("/worklets/noiseGate/workletProcessor.js"),
      ]);
      denoiserNode = new mod.RnnoiseWorkletNode(ctx, {
        maxChannels: 1,
        wasmBinary,
      });
    }

    // İnsan sesini kesmeyen eşikler (-50dB / -60dB)
    gateAggressive = new mod.NoiseGateWorkletNode(ctx, {
      openThreshold: -50,
      closeThreshold: -56,
      holdMs: 240,
      maxChannels: 1,
    });
    gateNormal = new mod.NoiseGateWorkletNode(ctx, {
      openThreshold: -60,
      closeThreshold: -66,
      holdMs: 320,
      maxChannels: 1,
    });

    src.connect(highpass);
    src.connect(dryGain);
    dryGain.connect(dest);

    highpass.connect(lowpass);
    lowpass.connect(denoiserNode);
    activeGate = initialMode === "AGGRESSIVE" ? gateAggressive : gateNormal;
    denoiserNode.connect(activeGate);
    activeGate.connect(wetGain);
    wetGain.connect(dest);
  } catch {
    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(wetGain);
    wetGain.connect(dest);
    src.connect(dryGain);
    dryGain.connect(dest);
  }

  const applyMode = (mode: NoiseSuppressionMode) => {
    if (mode === "OFF") {
      dryGain.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
      wetGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    } else {
      highpass.frequency.setTargetAtTime(
        mode === "AGGRESSIVE" ? 110 : 85,
        ctx.currentTime,
        0.02
      );
      lowpass.frequency.setTargetAtTime(
        mode === "AGGRESSIVE" ? 6500 : 10000,
        ctx.currentTime,
        0.02
      );
      if (denoiserNode && gateAggressive && gateNormal) {
        const nextGate = mode === "AGGRESSIVE" ? gateAggressive : gateNormal;
        if (activeGate !== nextGate) {
          try {
            denoiserNode.disconnect();
            activeGate?.disconnect();
          } catch {
            // ignore
          }
          activeGate = nextGate;
          denoiserNode.connect(activeGate);
          activeGate.connect(wetGain);
        }
      }
      dryGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      wetGain.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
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
