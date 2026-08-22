import { build } from 'esbuild';

/*
 * Encodes real audio and inspects the bytes that come out — run it with
 * `npm run check:mp3`.
 *
 * An audio encoder is the definition of something that fails without saying
 * so: the file saves, the file opens, and it is silent, or half the length it
 * should be, or a semitone flat because a sample rate was rounded to something
 * MPEG doesn't define. So this reads back what LAME produced — frame headers,
 * declared rate, declared channel mode, duration — rather than trusting that
 * a non-empty buffer means it worked.
 */

const bundle = await build({
  entryPoints: ['src/lib/mp3.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  // The same minifier production uses: lamejs is a port with a lot of
  // cross-file state, and a bundler that hoists the wrong thing breaks it in
  // exactly the way it broke the version this project first tried.
  minify: true,
});

const { MP3_KBPS, MP3_RATES, concat, encodeMp3, looksLikeMp3, nearestRate, resample, toInt16 } =
  await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
  );

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

/** A sine, the one signal whose every property is known before encoding. */
function tone(seconds, rate, hz = 440, amplitude = 0.5) {
  const samples = new Float32Array(Math.floor(seconds * rate));
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.sin((2 * Math.PI * hz * index) / rate) * amplitude;
  }
  return samples;
}

/* ── reading an MP3 back ──────────────────────────────────────────────────
   Enough of a frame parser to answer "is this the file we asked for": the
   header carries the version, the bitrate, the sample rate and the channel
   mode, and walking frame to frame proves the stream is continuous rather
   than a valid header in front of noise.                                    */

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const RATES_V1 = [44100, 48000, 32000, 0];
const RATES_V2 = [22050, 24000, 16000, 0];
const RATES_V25 = [11025, 12000, 8000, 0];

function frameAt(bytes, offset) {
  if (offset + 4 > bytes.length) return null;
  if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) return null;

  const versionBits = (bytes[offset + 1] >> 3) & 0x03;
  const layerBits = (bytes[offset + 1] >> 1) & 0x03;
  if (versionBits === 1 || layerBits === 0) return null;

  const version = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 2.5;
  const rates = version === 1 ? RATES_V1 : version === 2 ? RATES_V2 : RATES_V25;
  const rate = rates[(bytes[offset + 2] >> 2) & 0x03];
  const bitrate = (version === 1 ? BITRATES_V1 : BITRATES_V2)[(bytes[offset + 2] >> 4) & 0x0f];
  const padding = (bytes[offset + 2] >> 1) & 0x01;
  const mode = (bytes[offset + 3] >> 6) & 0x03;
  if (rate === 0 || bitrate === 0) return null;

  const samples = version === 1 ? 1152 : 576;
  const length = Math.floor((samples / 8) * ((bitrate * 1000) / rate)) + padding;
  return { version, rate, bitrate, mono: mode === 3, samples, length };
}

function readFrames(bytes) {
  const frames = [];
  let offset = 0;
  // Skip an ID3 tag if LAME wrote one.
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const size =
      ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    offset = 10 + size;
  }
  while (offset < bytes.length) {
    const frame = frameAt(bytes, offset);
    if (!frame) {
      offset += 1;
      continue;
    }
    frames.push(frame);
    offset += Math.max(4, frame.length);
  }
  return frames;
}

console.log('\nsample rates');

{
  report(nearestRate(44100) === 44100, 'a rate LAME knows is left alone');
  report(nearestRate(48000) === 48000, '…including 48k');
  report(nearestRate(47_999) === 48000, 'a rate one hertz off snaps to the nearest');
  report(nearestRate(96_000) === 48000, 'a rate above the table lands on the highest');
  report(nearestRate(4000) === 8000, 'a rate below it lands on the lowest');
  report(nearestRate(0) === 44100 && nearestRate(NaN) === 44100, 'nonsense falls back to 44.1k');
  report(
    MP3_RATES.every((rate) => nearestRate(rate) === rate),
    'every rate in the table is its own answer',
  );
}

console.log('\nresampling');

{
  const source = tone(1, 48000);
  const out = resample(source, 48000, 44100);
  report(Math.abs(out.length - 44100) <= 1, 'a second stays a second', ` (${out.length})`);
  report(resample(source, 44100, 44100) === source, 'no conversion is a no-op, not a copy');
  report(resample(new Float32Array(0), 48000, 44100).length === 0, 'nothing in, nothing out');

  // The tone has to survive the trip: peak amplitude, not shape, is what a
  // linear resampler can be held to.
  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  report(peak > 0.4 && peak <= 0.55, 'the signal keeps its level', ` (peak ${peak.toFixed(3)})`);

  const up = resample(tone(0.5, 22050), 22050, 44100);
  report(Math.abs(up.length - 22050) <= 1, 'upsampling doubles the samples', ` (${up.length})`);
}

console.log('\nfloats to 16-bit');

{
  const converted = toInt16(new Float32Array([0, 1, -1, 0.5, -0.5]));
  report(converted[0] === 0, 'silence stays silence');
  report(converted[1] === 32767, 'full scale is full scale');
  report(converted[2] === -32768, '…in both directions');
  report(Math.abs(converted[3] - 16383) <= 1, 'half is half');

  const clipped = toInt16(new Float32Array([4, -4, 1.0001]));
  report(
    clipped[0] === 32767 && clipped[1] === -32768 && clipped[2] === 32767,
    'anything past full scale clips instead of wrapping round to the other end',
  );
}

console.log('\nencoding');

{
  const rate = 44100;
  const seconds = 2;
  const bytes = await encodeMp3([tone(seconds, rate)], rate);
  const frames = readFrames(bytes);
  const duration = frames.reduce((total, frame) => total + frame.samples / frame.rate, 0);

  report(bytes.length > 0, 'mono audio produces a file', ` (${bytes.length} bytes)`);
  report(looksLikeMp3(bytes), 'it starts with an MPEG frame');
  report(frames.length > 60, 'it is a stream of frames, not one header', ` (${frames.length})`);
  report(frames.every((frame) => frame.rate === rate), 'every frame declares 44.1kHz');
  report(frames.every((frame) => frame.mono), 'every frame declares mono');
  report(frames.every((frame) => frame.bitrate === MP3_KBPS), `every frame declares ${MP3_KBPS}kbps`);
  report(
    Math.abs(duration - seconds) < 0.15,
    'the file lasts as long as the audio did',
    ` (${duration.toFixed(2)}s)`,
  );
}

{
  const rate = 44100;
  const left = tone(1, rate, 440);
  const right = tone(1, rate, 660);
  const bytes = await encodeMp3([left, right], rate);
  const frames = readFrames(bytes);
  report(bytes.length > 0, 'stereo audio produces a file', ` (${bytes.length} bytes)`);
  report(
    frames.length > 0 && frames.every((frame) => !frame.mono),
    'and every frame of it declares stereo',
  );
}

{
  // Four channels: LAME takes two, and the extractor must not hand it more.
  const rate = 44100;
  const bytes = await encodeMp3(
    [tone(0.5, rate), tone(0.5, rate, 660), tone(0.5, rate, 880), tone(0.5, rate, 220)],
    rate,
  );
  report(bytes.length > 0 && looksLikeMp3(bytes), 'surround audio folds down rather than failing');
}

{
  const bytes = await encodeMp3([tone(0.5, 48000)], 47_999);
  const frames = readFrames(bytes);
  report(
    frames.length > 0 && frames.every((frame) => frame.rate === 48000),
    'an odd sample rate is resampled to one MPEG defines, not passed through',
  );
}

{
  const bytes = await encodeMp3([tone(0.5, 22050)], 22050);
  const frames = readFrames(bytes);
  report(
    frames.length > 0 && frames.every((frame) => frame.rate === 22050),
    'a low rate encodes as MPEG-2 rather than being stretched to 44.1k',
  );
}

{
  const rate = 44100;
  const seen = [];
  await encodeMp3([tone(3, rate)], rate, (fraction) => seen.push(fraction));
  report(seen.length > 1, 'progress is reported more than once', ` (${seen.length} times)`);
  report(
    seen.every((value, index) => index === 0 || value >= seen[index - 1]),
    'progress never goes backwards',
  );
  report(seen[seen.length - 1] === 1, 'progress finishes at exactly 1');
  report(
    seen.every((value) => value >= 0 && value <= 1),
    'progress stays inside its bounds',
  );
}

{
  let failed = '';
  try {
    await encodeMp3([], 44100);
  } catch (error) {
    failed = String(error);
  }
  report(failed.includes('no audio'), 'no channels is an error, not an empty file');

  failed = '';
  try {
    await encodeMp3([new Float32Array(0)], 44100);
  } catch (error) {
    failed = String(error);
  }
  report(failed.includes('no audio'), 'an empty channel is too');
}

{
  const rate = 44100;
  const silence = new Float32Array(rate);
  const bytes = await encodeMp3([silence], rate);
  report(looksLikeMp3(bytes) && bytes.length > 0, 'a second of silence is still a valid file');

  const short = await encodeMp3([tone(0.01, rate)], rate);
  report(looksLikeMp3(short), 'audio shorter than a single frame still flushes to a file');
}

console.log('\nbuffers');

{
  const joined = concat([new Uint8Array([1, 2]), new Uint8Array([3]), new Uint8Array([])]);
  report(joined.length === 3 && joined[2] === 3, 'parts join in order');
  report(concat([]).length === 0, 'no parts join to nothing');
  report(!looksLikeMp3(new Uint8Array([0, 1, 2, 3])), 'random bytes are not an MP3');
  report(!looksLikeMp3(new Uint8Array([0xff])), 'a truncated header is not an MP3');
  report(looksLikeMp3(new Uint8Array([0x49, 0x44, 0x33, 0x04])), 'an ID3 tag counts as one');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
