/* 生成示例项目的一段轻柔主题旋律 WAV。
   运行：node scripts/make-sample-audio.mjs */

import { writeFileSync } from 'node:fs';

const sampleRate = 44100;
const duration = 18;
const frames = sampleRate * duration;
const samples = new Float32Array(frames);

const notes = [440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25];
const step = 0.55;

function bell(t, frequency, amplitude) {
  const attack = Math.min(t / 0.02, 1);
  const decay = Math.exp(-t * 3.2);
  const body =
    Math.sin(2 * Math.PI * frequency * t) * 0.72 +
    Math.sin(2 * Math.PI * frequency * 2 * t) * 0.18 +
    Math.sin(2 * Math.PI * frequency * 3 * t) * 0.08;
  return body * attack * decay * amplitude;
}

for (let index = 0; index < Math.floor(duration / step); index += 1) {
  const frequency = notes[index % notes.length];
  const start = Math.floor(index * step * sampleRate);
  const isRest = index % 7 === 6;
  if (isRest) continue;
  const amplitude = index % 8 === 0 ? 0.34 : 0.22;
  for (let offset = 0; offset < sampleRate * 2.2; offset += 1) {
    const position = start + offset;
    if (position >= frames) break;
    const t = offset / sampleRate;
    samples[position] += bell(t, frequency, amplitude);
  }
}

// 低音铺底，让旋律不孤零零。
for (let position = 0; position < frames; position += 1) {
  const t = position / sampleRate;
  const pad =
    Math.sin(2 * Math.PI * 110 * t) * 0.045 +
    Math.sin(2 * Math.PI * 164.81 * t) * 0.03;
  samples[position] += pad * (0.75 + 0.25 * Math.sin(2 * Math.PI * 0.08 * t));
}

// 整体淡入淡出 + 软限幅。
const fade = sampleRate * 1.6;
for (let position = 0; position < frames; position += 1) {
  let gain = 1;
  if (position < fade) gain = position / fade;
  if (position > frames - fade) gain = (frames - position) / fade;
  samples[position] = Math.tanh(samples[position] * 1.4) * gain;
}

const buffer = Buffer.alloc(44 + frames * 2);
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + frames * 2, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(1, 22);
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(sampleRate * 2, 28);
buffer.writeUInt16LE(2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(frames * 2, 40);
for (let position = 0; position < frames; position += 1) {
  const value = Math.max(-1, Math.min(1, samples[position]));
  buffer.writeInt16LE(Math.round(value * 32767), 44 + position * 2);
}

writeFileSync(
  new URL('../../GameStudioDesign/assets/audio/界面主题.wav', import.meta.url),
  buffer,
);
console.log(`wrote 界面主题.wav (${buffer.length} bytes)`);
