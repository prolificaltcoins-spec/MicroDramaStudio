/**
 * Audio export utilities — decode base64 audio, combine segments in order,
 * and encode the result as a downloadable WAV file.
 */

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function isRawPcm(mimeType: string): boolean { return /l16|pcm/i.test(mimeType); }
function pcmRate(mimeType: string): number { const m = mimeType.match(/rate=(\d+)/); return m ? parseInt(m[1], 10) : 24000; }
/** Gemini TTS returns raw 16-bit PCM (audio/L16) browsers cannot play/download directly. Wrap as WAV. */
export function playableAudio(base64: string, mimeType: string): { base64: string; mimeType: string } {
  if (!isRawPcm(mimeType)) return { base64, mimeType };
  const pcm = base64ToUint8(base64); const rate = pcmRate(mimeType);
  const wav = new Uint8Array(44 + pcm.length); const v = new DataView(wav.buffer);
  const ws = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, pcm.length, true); wav.set(pcm, 44);
  return { base64: uint8ToBase64(wav), mimeType: 'audio/wav' };
}
async function decodeToAudioBuffer(
  ctx: AudioContext,
  base64: string,
  mimeType: string,
): Promise<AudioBuffer> {
  const playable = playableAudio(base64, mimeType);
  const bytes = base64ToUint8(playable.base64);
  const arrayBuffer = bytes.buffer.slice(0, bytes.byteLength);
  return ctx.decodeAudioData(arrayBuffer);
}

function combineBuffers(ctx: AudioContext, buffers: AudioBuffer[]): AudioBuffer {
  const numChannels = Math.max(...buffers.map((b) => b.numberOfChannels));
  const sampleRate = ctx.sampleRate;
  const totalLength = buffers.reduce((sum, b) => sum + b.length, 0);

  const result = ctx.createBuffer(numChannels, totalLength, sampleRate);

  let offset = 0;
  for (const buf of buffers) {
    for (let ch = 0; ch < numChannels; ch++) {
      const srcChannel = ch < buf.numberOfChannels ? ch : 0;
      const srcData = buf.getChannelData(srcChannel);
      result.getChannelData(ch).set(srcData, offset);
    }
    offset += buf.length;
  }

  return result;
}

function audioBufferToWav(buffer: AudioBuffer): Uint8Array {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;

  const wav = new Uint8Array(totalSize);
  const view = new DataView(wav.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, totalSize - 8, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) channels.push(buffer.getChannelData(ch));

  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return wav;
}

export interface AudioSegment {
  id: string;
  base64: string;
  mimeType: string;
}

export interface ExportProgress {
  current: number;
  total: number;
  phase: 'decoding' | 'combining' | 'encoding' | 'done';
}

export type ExportFormat = 'wav' | 'original';

/**
 * Combine multiple audio segments (in order) into a single downloadable WAV file.
 * Returns a base64-encoded WAV string and its MIME type.
 */
export async function combineAudioSegments(
  segments: AudioSegment[],
  onProgress?: (p: ExportProgress) => void,
): Promise<{ base64: string; mimeType: string; error?: string }> {
  if (segments.length === 0) {
    return { base64: '', mimeType: '', error: 'No audio segments to combine' };
  }

  if (segments.length === 1) {
    onProgress?.({ current: 1, total: 1, phase: 'done' });
    return playableAudio(segments[0].base64, segments[0].mimeType);
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const buffers: AudioBuffer[] = [];
    for (let i = 0; i < segments.length; i++) {
      onProgress?.({ current: i, total: segments.length, phase: 'decoding' });
      try {
        const buf = await decodeToAudioBuffer(ctx, segments[i].base64, segments[i].mimeType);
        buffers.push(buf);
      } catch {
        // skip segments that fail to decode
      }
    }

    if (buffers.length === 0) {
      return { base64: '', mimeType: '', error: 'Failed to decode any audio segments' };
    }

    onProgress?.({ current: buffers.length, total: segments.length, phase: 'combining' });
    const combined = combineBuffers(ctx, buffers);

    onProgress?.({ current: buffers.length, total: segments.length, phase: 'encoding' });
    const wavBytes = audioBufferToWav(combined);
    const wavBase64 = uint8ToBase64(wavBytes);

    onProgress?.({ current: segments.length, total: segments.length, phase: 'done' });
    return { base64: wavBase64, mimeType: 'audio/wav' };
  } finally {
    ctx.close();
  }
}

/** Download a base64-encoded audio blob as a file. */
export function downloadBase64Audio(base64In: string, mimeTypeIn: string, filename: string): void {
  const { base64, mimeType } = playableAudio(base64In, mimeTypeIn);
  const bytes = base64ToUint8(base64);
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const ext = mimeType.split('/')[1]?.split(';')[0] ?? 'mp3';
  a.download = `${filename}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Extract waveform peaks from base64 audio for visualisation. */
export async function extractWaveform(
  base64: string,
  mimeType: string,
  bars: number,
): Promise<number[]> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const buffer = await decodeToAudioBuffer(ctx, base64, mimeType);
      const data = buffer.getChannelData(0);
      const samplesPerBar = Math.floor(data.length / bars);
      const peaks: number[] = [];
      for (let i = 0; i < bars; i++) {
        let max = 0;
        const start = i * samplesPerBar;
        const end = Math.min(start + samplesPerBar, data.length);
        for (let j = start; j < end; j++) {
          const abs = Math.abs(data[j]);
          if (abs > max) max = abs;
        }
        peaks.push(max);
      }
      const maxPeak = Math.max(...peaks, 0.001);
      return peaks.map((p) => p / maxPeak);
    } finally {
      ctx.close();
    }
  } catch {
    return Array.from({ length: bars }, () => Math.random() * 0.6 + 0.1);
  }
}

/** Format seconds as M:SS */
export function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
