import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SECP256K1_WGSL_SHADER,
  bigintToU16Limbs,
  hash20ToLittleEndianU32Words,
  u16LimbsToBigint,
} from './webgpuEngine';
import { deriveCompressedHash160 } from './bitcoinAddressCodec';

test('bigintToU16Limbs and u16LimbsToBigint round-trip 256-bit secp256k1 scalars cleanly', () => {
  const samples = [
    0n,
    1n,
    0x400000000000000000n,
    0x7fffffffffffffffffn,
    0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn,
    0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  ];
  for (const s of samples) {
    const limbs = bigintToU16Limbs(s);
    assert.equal(limbs.length, 16);
    assert.equal(u16LimbsToBigint(limbs), s);
  }
});

test('hash20ToLittleEndianU32Words packs 20 bytes into 5 unsigned 32-bit words', () => {
  const h = deriveCompressedHash160(0x202n);
  const words = hash20ToLittleEndianU32Words(h);
  assert.equal(words.length, 5);
  for (let i = 0; i < 5; i++) {
    assert.ok(words[i] >= 0 && words[i] <= 0xffffffff);
  }
});

test('WGSL compute shader includes required entry point and bindings', () => {
  assert.ok(SECP256K1_WGSL_SHADER.includes('@compute @workgroup_size(64)'));
  assert.ok(SECP256K1_WGSL_SHADER.includes('fn main('));
  assert.ok(SECP256K1_WGSL_SHADER.includes('check_hash160'));
});
