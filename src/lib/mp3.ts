/**
 * PCM in, MP3 out.
 *
 * The audio arrives as `AudioBuffer` channels — 32-bit floats at whatever rate
 * the video was encoded at — and LAME wants 16-bit integers at one of the
 * sample rates MPEG actually defines. Both of those conversions are the kind
 * of thing that fails quietly: a rate LAME doesn't know produces a file that
 * plays at the wrong pitch, and a float that runs past ±1 wraps around into a
 * click instead of clipping. `npm run check:mp3` holds both of those down.
 *
 * Encoding runs in blocks with a yield between them. It is fast — a 30-second
 * reel is about a second of work — but that second lands on the page's own
 * thread, and a frozen Instagram is a worse answer than a slower save.
 */

import { Mp3Encoder } from '@breezystack/lamejs';

export const MP3_KBPS = 192;

/** Every sample rate MPEG-1 and MPEG-2 define. Anything else is resampled. */
export const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

/** One MP3 frame is 1152 samples; this is 64 of them between yields. */
const BLOCK = 1152 * 64;

export function nearestRate(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 44100;
  let best = MP3_RATES[0];
  for (const candidate of MP3_RATES) {
    if (Math.abs(candidate - rate) < Math.abs(best - rate)) best = candidate;
  }
  return best;
}

/**
 * Linear resampling. Not the best filter there is, but the only rates this
 * ever sees are the handful a phone camera produces, and every one of them is
 * already inside LAME's table — this is the path that runs when Instagram
 * hands back something exotic, not the common one.
 */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to || input.length === 0) return input;
  const ratio = from / to;
  const length = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio;
    const left = Math.floor(position);
    const right = Math.min(left + 1, input.length - 1);
    const drift = position - left;
    output[index] = input[left] * (1 - drift) + input[right] * drift;
  }
  return output;
}

/** Floats to signed 16-bit, clipped rather than wrapped. */
export function toInt16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let index = 0; index < input.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, input[index]));
    output[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return output;
}

export interface Mp3Progress {
  (fraction: number): void;
}

/**
 * Mono or stereo; anything wider is folded down to the first two channels,
 * because that is what LAME takes and what a music track is anyway.
 */
export async function encodeMp3(
  channels: Float32Array[],
  sampleRate: number,
  onProgress?: Mp3Progress,
): Promise<Uint8Array> {
  if (channels.length === 0 || channels[0].length === 0) {
    throw new Error('no audio to encode');
  }

  const rate = nearestRate(sampleRate);
  const stereo = channels.length > 1;
  const left = toInt16(resample(channels[0], sampleRate, rate));
  const right = stereo ? toInt16(resample(channels[1], sampleRate, rate)) : left;
  const frames = Math.min(left.length, right.length);

  const encoder = new Mp3Encoder(stereo ? 2 : 1, rate, MP3_KBPS);
  const parts: Uint8Array[] = [];

  for (let offset = 0; offset < frames; offset += BLOCK) {
    const end = Math.min(offset + BLOCK, frames);
    const block = stereo
      ? encoder.encodeBuffer(left.subarray(offset, end), right.subarray(offset, end))
      : encoder.encodeBuffer(left.subarray(offset, end));
    if (block.length > 0) parts.push(new Uint8Array(block));
    onProgress?.(end / frames);
    await pause();
  }

  const tail = encoder.flush();
  if (tail.length > 0) parts.push(new Uint8Array(tail));
  onProgress?.(1);

  return concat(parts);
}

function pause(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** True for a buffer that starts with an MPEG audio frame (or an ID3 header). */
export function looksLikeMp3(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}
