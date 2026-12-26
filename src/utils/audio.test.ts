import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cosineSimilarity,
  downsampleFloat32,
  float32ToPcm16Bytes,
  isSafeHttpUrl,
  pcm16BytesToFloat32,
} from './audio.ts';

test('PCM16 round-trip clamps out-of-range samples and preserves waveform', () => {
  const input = new Float32Array([-1.5, -0.5, 0, 0.5, 1.5]);
  const bytes = float32ToPcm16Bytes(input);
  assert.equal(bytes.byteLength, 10);
  const decoded = pcm16BytesToFloat32(bytes);
  assert.equal(decoded.length, 5);
  assert.ok(decoded[0] <= -0.99);
  assert.ok(Math.abs(decoded[1] + 0.5) < 0.01);
  assert.equal(decoded[2], 0);
  assert.ok(Math.abs(decoded[3] - 0.5) < 0.01);
  assert.ok(decoded[4] >= 0.99);
});

test('downsampleFloat32 reduces 48kHz buffer to 16kHz length accurately', () => {
  const input = new Float32Array(4800).fill(0.25);
  const out = downsampleFloat32(input, 48000, 16000);
  assert.equal(out.length, 1600);
  assert.ok(Math.abs(out[0] - 0.25) < 1e-6);
});

test('cosineSimilarity computes expected values and guards zero vectors', () => {
  assert.ok(Math.abs(cosineSimilarity([1, 2, 3], [1, 2, 3]) - 1) < 1e-6);
  assert.ok(Math.abs(cosineSimilarity([1, 0], [0, 1]) - 0) < 1e-6);
  assert.ok(Math.abs(cosineSimilarity([1, 0], [-1, 0]) + 1) < 1e-6);
  assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
  assert.equal(cosineSimilarity([], []), 0);
});

test('isSafeHttpUrl allows http/https and rejects unsafe schemes', () => {
  assert.equal(isSafeHttpUrl('https://maps.google.com/?cid=123'), true);
  assert.equal(isSafeHttpUrl('http://example.com/place'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not-a-url'), false);
});
