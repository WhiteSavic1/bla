import type {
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

let cachedWasmPromise: Promise<ArrayBuffer> | null = null;

async function getRnnoiseWasm(): Promise<ArrayBuffer> {
  if (!cachedWasmPromise) {
    const { loadRnnoise } = await import("@sapphi-red/web-noise-suppressor");
    cachedWasmPromise = loadRnnoise({
      url: "/worklets/rnnoise.wasm",
      simdUrl: "/worklets/rnnoise_simd.wasm",
    }).catch((err) => {
      cachedWasmPromise = null;
      throw err;
    });
  }
  return cachedWasmPromise;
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

  // RNNoise 48kHz örnekleme hızı bekler
  const ctx = new Ctor({ sampleRate: 48000 });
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
  highpass.frequency.value = initialMode === "AGGRESSIVE" ? 140 : 100;
  highpass.Q.value = 0.8;

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();

  let rnnoiseNode: RnnoiseWorkletNodeType | null = null;
  let gateAggressive: NoiseGateWorkletNodeType | null = null;
  let gateNormal: NoiseGateWorkletNodeType | null = null;
  let activeGate: NoiseGateWorkletNodeType | null = null;

  try {
    const [{ RnnoiseWorkletNode, NoiseGateWorkletNode }, wasmBinary] =
      await Promise.all([
        import("@sapphi-red/web-noise-suppressor"),
        getRnnoiseWasm(),
        ctx.audioWorklet.addModule("/worklets/rnnoise/workletProcessor.js"),
        ctx.audioWorklet.addModule("/worklets/noiseGate/workletProcessor.js"),
      ]);

    rnnoiseNode = new RnnoiseWorkletNode(ctx, {
      maxChannels: 1,
      wasmBinary,
    });
    gateAggressive = new NoiseGateWorkletNode(ctx, {
      openThreshold: -40,
      closeThreshold: -46,
      holdMs: 160,
      maxChannels: 1,
    });
    gateNormal = new NoiseGateWorkletNode(ctx, {
      openThreshold: -52,
      closeThreshold: -58,
      holdMs: 240,
      maxChannels: 1,
    });

    src.connect(highpass);
    src.connect(dryGain);
    dryGain.connect(dest);

    highpass.connect(rnnoiseNode);
    activeGate = initialMode === "AGGRESSIVE" ? gateAggressive : gateNormal;
    rnnoiseNode.connect(activeGate);
    activeGate.connect(wetGain);
    wetGain.connect(dest);
  } catch {
    // Worklet yüklenemezse temiz highpass + kompresör yedeğine düş
    src.connect(highpass);
    highpass.connect(wetGain);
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
        mode === "AGGRESSIVE" ? 140 : 100,
        ctx.currentTime,
        0.02
      );
      if (rnnoiseNode && gateAggressive && gateNormal) {
        const nextGate = mode === "AGGRESSIVE" ? gateAggressive : gateNormal;
        if (activeGate !== nextGate) {
          try {
            rnnoiseNode.disconnect();
            activeGate?.disconnect();
          } catch {
            // ignore
          }
          activeGate = nextGate;
          rnnoiseNode.connect(activeGate);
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
        rnnoiseNode?.destroy();
      } catch {
        // ignore
      }
      ctx.close().catch(() => {});
    },
  };
}
