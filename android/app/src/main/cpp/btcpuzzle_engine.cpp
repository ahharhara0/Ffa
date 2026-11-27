#include "btcpuzzle_engine.h"

#include <algorithm>
#include <chrono>
#include <cstring>
#include <mutex>
#include <random>
#include <thread>

#if defined(__linux__) || defined(__ANDROID__)
#include <sys/auxv.h>
#include <unistd.h>
#if defined(__aarch64__)
#ifndef HWCAP_SHA2
#define HWCAP_SHA2 (1 << 6)
#endif
#endif
#endif

namespace btcpuzzle {

// Declared in sha256_arm_crypto.cpp
void sha256_single_block_arm_crypto(const uint32_t w16[16], uint32_t outDigest8[8]);
bool armCryptoCompiled();

namespace {

// secp256k1 field prime p = 2^256 - 2^32 - 977
constexpr U256 SECP_P = {{
    0xfffffffefffffc2fULL,
    0xffffffffffffffffULL,
    0xffffffffffffffffULL,
    0xffffffffffffffffULL,
}};

// Generator G affine coordinates
constexpr U256 SECP_GX = {{
    0x59f2815b16f81798ULL,
    0x029bfcdb2dce28d9ULL,
    0x55a06295ce870b07ULL,
    0x79be667ef9dcbbacULL,
}};

constexpr U256 SECP_GY = {{
    0x9c47d08ffb10d4b8ULL,
    0xfd17b448a6855419ULL,
    0x5da4fbfc0e1108a8ULL,
    0x483ada7726a3c465ULL,
}};

constexpr uint64_t SECP_K_FOLD = 0x1000003d1ULL; // 2^32 + 977

inline U256 u256FromU64(uint64_t v) {
  return U256{{v, 0, 0, 0}};
}

inline bool isZeroU256(const U256& a) {
  return (a.d[0] | a.d[1] | a.d[2] | a.d[3]) == 0;
}

int bitLengthU256(const U256& a) {
  for (int i = 3; i >= 0; --i) {
    if (a.d[i] != 0) {
      int b = 64;
#if defined(__GNUC__) || defined(__clang__)
      b = 64 - __builtin_clzll(a.d[i]);
#else
      uint64_t x = a.d[i];
      b = 0;
      while (x) {
        x >>= 1;
        b++;
      }
#endif
      return i * 64 + b;
    }
  }
  return 0;
}

inline int getBitU256(const U256& a, int bitIdx) {
  return (a.d[bitIdx >> 6] >> (bitIdx & 63)) & 1;
}

U256 shrU256(const U256& a, int shift) {
  if (shift <= 0) return a;
  if (shift >= 256) return U256{{0, 0, 0, 0}};
  U256 r{{0, 0, 0, 0}};
  int wordShift = shift >> 6;
  int bitShift = shift & 63;
  for (int i = 0; i + wordShift < 4; ++i) {
    r.d[i] = a.d[i + wordShift] >> bitShift;
    if (bitShift > 0 && i + wordShift + 1 < 4) {
      r.d[i] |= a.d[i + wordShift + 1] << (64 - bitShift);
    }
  }
  return r;
}

U256 shlU256(const U256& a, int shift) {
  if (shift <= 0) return a;
  if (shift >= 256) return U256{{0, 0, 0, 0}};
  U256 r{{0, 0, 0, 0}};
  int wordShift = shift >> 6;
  int bitShift = shift & 63;
  for (int i = 3; i >= wordShift; --i) {
    r.d[i] = a.d[i - wordShift] << bitShift;
    if (bitShift > 0 && i - wordShift - 1 >= 0) {
      r.d[i] |= a.d[i - wordShift - 1] >> (64 - bitShift);
    }
  }
  return r;
}

U256 maskLowBitsU256(const U256& a, int bits) {
  if (bits <= 0) return U256{{0, 0, 0, 0}};
  if (bits >= 256) return a;
  U256 r = a;
  int fullWords = bits >> 6;
  int remBits = bits & 63;
  if (remBits > 0 && fullWords < 4) {
    r.d[fullWords] &= ((1ULL << remBits) - 1ULL);
    fullWords++;
  }
  for (int i = fullWords; i < 4; ++i) {
    r.d[i] = 0;
  }
  return r;
}

U256 orU256(const U256& a, const U256& b) {
  return U256{{a.d[0] | b.d[0], a.d[1] | b.d[1], a.d[2] | b.d[2], a.d[3] | b.d[3]}};
}

U256 xorU256(const U256& a, const U256& b) {
  return U256{{a.d[0] ^ b.d[0], a.d[1] ^ b.d[1], a.d[2] ^ b.d[2], a.d[3] ^ b.d[3]}};
}

void divModU256(const U256& a, const U256& b, U256& qOut, U256& rOut) {
  qOut = U256{{0, 0, 0, 0}};
  rOut = U256{{0, 0, 0, 0}};
  if (isZeroU256(b)) return;
  int msb = bitLengthU256(a);
  for (int i = msb - 1; i >= 0; --i) {
    // r = (r << 1) | bit(a, i)
    rOut = shlU256(rOut, 1);
    rOut.d[0] |= static_cast<uint64_t>(getBitU256(a, i));
    if (compareU256(rOut, b) >= 0) {
      rOut = subU256(rOut, b);
      qOut.d[i >> 6] |= (1ULL << (i & 63));
    }
  }
}

U256 mulU256Low(const U256& a, const U256& b) {
#if defined(__SIZEOF_INT128__)
  uint64_t r[4] = {0, 0, 0, 0};
  for (int i = 0; i < 4; ++i) {
    unsigned __int128 carry = 0;
    for (int j = 0; i + j < 4; ++j) {
      unsigned __int128 cur = static_cast<unsigned __int128>(r[i + j]) +
                              static_cast<unsigned __int128>(a.d[i]) * b.d[j] + carry;
      r[i + j] = static_cast<uint64_t>(cur);
      carry = cur >> 64;
    }
  }
  return U256{{r[0], r[1], r[2], r[3]}};
#else
  uint32_t al[8], bl[8], rl[8] = {0};
  for (int i = 0; i < 4; ++i) {
    al[2 * i] = static_cast<uint32_t>(a.d[i]);
    al[2 * i + 1] = static_cast<uint32_t>(a.d[i] >> 32);
    bl[2 * i] = static_cast<uint32_t>(b.d[i]);
    bl[2 * i + 1] = static_cast<uint32_t>(b.d[i] >> 32);
  }
  for (int i = 0; i < 8; ++i) {
    uint64_t carry = 0;
    for (int j = 0; i + j < 8; ++j) {
      uint64_t cur = static_cast<uint64_t>(rl[i + j]) +
                     static_cast<uint64_t>(al[i]) * bl[j] + carry;
      rl[i + j] = static_cast<uint32_t>(cur);
      carry = cur >> 32;
    }
  }
  U256 out{};
  for (int i = 0; i < 4; ++i) {
    out.d[i] = static_cast<uint64_t>(rl[2 * i]) | (static_cast<uint64_t>(rl[2 * i + 1]) << 32);
  }
  return out;
#endif
}

// --- Field Arithmetic mod SECP_P ---

inline bool fe_gte_p(const U256& a) {
  return compareU256(a, SECP_P) >= 0;
}

inline U256 fe_add(const U256& a, const U256& b) {
#if defined(__SIZEOF_INT128__)
  unsigned __int128 acc = static_cast<unsigned __int128>(a.d[0]) + b.d[0];
  U256 r;
  r.d[0] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + a.d[1] + b.d[1];
  r.d[1] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + a.d[2] + b.d[2];
  r.d[2] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + a.d[3] + b.d[3];
  r.d[3] = static_cast<uint64_t>(acc);
  uint64_t carry = static_cast<uint64_t>(acc >> 64);
  if (carry || fe_gte_p(r)) {
    // Adding (1 << 256) - P = 0x1000003d1ULL is equivalent to subtracting P modulo 2^256
    unsigned __int128 s = static_cast<unsigned __int128>(r.d[0]) + SECP_K_FOLD;
    r.d[0] = static_cast<uint64_t>(s);
    s = (s >> 64) + r.d[1];
    r.d[1] = static_cast<uint64_t>(s);
    s = (s >> 64) + r.d[2];
    r.d[2] = static_cast<uint64_t>(s);
    s = (s >> 64) + r.d[3];
    r.d[3] = static_cast<uint64_t>(s);
  }
  return r;
#else
  U256 r = addU256(a, b);
  bool overflow = compareU256(r, a) < 0;
  if (overflow || fe_gte_p(r)) {
    r = subU256(r, SECP_P);
  }
  return r;
#endif
}

inline U256 fe_sub(const U256& a, const U256& b) {
#if defined(__SIZEOF_INT128__)
  U256 r;
  uint64_t borrow = 0;
  for (int i = 0; i < 4; ++i) {
    unsigned __int128 ai = a.d[i];
    unsigned __int128 bi = static_cast<unsigned __int128>(b.d[i]) + borrow;
    if (ai < bi) {
      r.d[i] = static_cast<uint64_t>(ai + (static_cast<unsigned __int128>(1) << 64) - bi);
      borrow = 1;
    } else {
      r.d[i] = static_cast<uint64_t>(ai - bi);
      borrow = 0;
    }
  }
  if (borrow) {
    // Add P (equivalent to subtracting 0x1000003d1ULL mod 2^256)
    unsigned __int128 acc = static_cast<unsigned __int128>(r.d[0]) + SECP_P.d[0];
    r.d[0] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + r.d[1] + SECP_P.d[1];
    r.d[1] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + r.d[2] + SECP_P.d[2];
    r.d[2] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + r.d[3] + SECP_P.d[3];
    r.d[3] = static_cast<uint64_t>(acc);
  }
  return r;
#else
  U256 r = subU256(a, b);
  if (compareU256(a, b) < 0) {
    r = addU256(r, SECP_P);
  }
  return r;
#endif
}

inline U256 fe_mul(const U256& a, const U256& b) {
#if defined(__SIZEOF_INT128__)
  uint64_t t[8] = {0, 0, 0, 0, 0, 0, 0, 0};
  for (int i = 0; i < 4; ++i) {
    unsigned __int128 carry = 0;
    const uint64_t ai = a.d[i];
    for (int j = 0; j < 4; ++j) {
      unsigned __int128 cur = static_cast<unsigned __int128>(t[i + j]) +
                              static_cast<unsigned __int128>(ai) * b.d[j] + carry;
      t[i + j] = static_cast<uint64_t>(cur);
      carry = cur >> 64;
    }
    t[i + 4] = static_cast<uint64_t>(carry);
  }

  // First Solinas fold: t[0..3] + t[4..7] * (2^32 + 977)
  uint64_t s[5];
  unsigned __int128 acc = static_cast<unsigned __int128>(t[0]) +
                          static_cast<unsigned __int128>(t[4]) * SECP_K_FOLD;
  s[0] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + t[1] + static_cast<unsigned __int128>(t[5]) * SECP_K_FOLD;
  s[1] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + t[2] + static_cast<unsigned __int128>(t[6]) * SECP_K_FOLD;
  s[2] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + t[3] + static_cast<unsigned __int128>(t[7]) * SECP_K_FOLD;
  s[3] = static_cast<uint64_t>(acc);
  s[4] = static_cast<uint64_t>(acc >> 64);

  // Second fold: s[0..3] + s[4] * (2^32 + 977)
  U256 r;
  acc = static_cast<unsigned __int128>(s[0]) +
        static_cast<unsigned __int128>(s[4]) * SECP_K_FOLD;
  r.d[0] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + s[1];
  r.d[1] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + s[2];
  r.d[2] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + s[3];
  r.d[3] = static_cast<uint64_t>(acc);
  uint64_t top = static_cast<uint64_t>(acc >> 64);

  if (top) {
    acc = static_cast<unsigned __int128>(r.d[0]) +
          static_cast<unsigned __int128>(top) * SECP_K_FOLD;
    r.d[0] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + r.d[1];
    r.d[1] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + r.d[2];
    r.d[2] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + r.d[3];
    r.d[3] = static_cast<uint64_t>(acc);
  }
  if (fe_gte_p(r)) {
    r = subU256(r, SECP_P);
  }
  return r;
#else
  // Portable 32-bit limb multiplication + Solinas reduction for armeabi-v7a
  uint32_t al[8], bl[8], t[16] = {0};
  for (int i = 0; i < 4; ++i) {
    al[2 * i] = static_cast<uint32_t>(a.d[i]);
    al[2 * i + 1] = static_cast<uint32_t>(a.d[i] >> 32);
    bl[2 * i] = static_cast<uint32_t>(b.d[i]);
    bl[2 * i + 1] = static_cast<uint32_t>(b.d[i] >> 32);
  }
  for (int i = 0; i < 8; ++i) {
    uint64_t carry = 0;
    for (int j = 0; j < 8; ++j) {
      uint64_t cur = static_cast<uint64_t>(t[i + j]) +
                     static_cast<uint64_t>(al[i]) * bl[j] + carry;
      t[i + j] = static_cast<uint32_t>(cur);
      carry = cur >> 32;
    }
    t[i + 8] = static_cast<uint32_t>(carry);
  }

  uint64_t acc[10] = {0};
  for (int i = 0; i < 8; ++i) acc[i] = t[i];
  for (int i = 0; i < 8; ++i) {
    uint64_t hi = t[i + 8];
    acc[i] += hi * 977ULL;
    acc[i + 1] += hi;
  }
  for (int i = 0; i < 9; ++i) {
    acc[i + 1] += acc[i] >> 32;
    acc[i] &= 0xffffffffULL;
  }
  // Fold acc[8..9]
  uint64_t carry = acc[8] | (acc[9] << 32);
  acc[8] = 0;
  acc[9] = 0;
  uint64_t c0 = carry * 977ULL;
  uint64_t c1 = carry;
  acc[0] += c0 & 0xffffffffULL;
  acc[1] += (c0 >> 32) + (c1 & 0xffffffffULL);
  acc[2] += (c1 >> 32);
  for (int i = 0; i < 8; ++i) {
    acc[i + 1] += acc[i] >> 32;
    acc[i] &= 0xffffffffULL;
  }
  if (acc[8]) {
    uint64_t extra = acc[8];
    acc[0] += extra * 977ULL;
    acc[1] += extra;
    for (int i = 0; i < 7; ++i) {
      acc[i + 1] += acc[i] >> 32;
      acc[i] &= 0xffffffffULL;
    }
  }

  U256 r;
  for (int i = 0; i < 4; ++i) {
    r.d[i] = acc[2 * i] | (acc[2 * i + 1] << 32);
  }
  if (fe_gte_p(r)) {
    r = subU256(r, SECP_P);
  }
  return r;
#endif
}

inline U256 fe_sqr(const U256& a) {
#if defined(__SIZEOF_INT128__)
  uint64_t t[8] = {0, 0, 0, 0, 0, 0, 0, 0};

  // Off-diagonal symmetric pairs a[i] * a[j] (i < j)
  for (int i = 0; i < 3; ++i) {
    unsigned __int128 carry = 0;
    const uint64_t ai = a.d[i];
    for (int j = i + 1; j < 4; ++j) {
      unsigned __int128 cur = static_cast<unsigned __int128>(t[i + j]) +
                              static_cast<unsigned __int128>(ai) * a.d[j] + carry;
      t[i + j] = static_cast<uint64_t>(cur);
      carry = cur >> 64;
    }
    t[i + 4] += static_cast<uint64_t>(carry);
  }

  // Double off-diagonal terms and add diagonal squares a[i]^2
  uint64_t topBit = t[7] >> 63;
  for (int i = 7; i >= 1; --i) {
    t[i] = (t[i] << 1) | (t[i - 1] >> 63);
  }
  t[0] <<= 1;

  unsigned __int128 acc = 0;
  for (int i = 0; i < 4; ++i) {
    unsigned __int128 sq = static_cast<unsigned __int128>(a.d[i]) * a.d[i];
    acc += static_cast<unsigned __int128>(t[2 * i]) + static_cast<uint64_t>(sq);
    t[2 * i] = static_cast<uint64_t>(acc);
    acc = (acc >> 64) + t[2 * i + 1] + (sq >> 64);
    t[2 * i + 1] = static_cast<uint64_t>(acc);
    acc >>= 64;
  }
  (void)topBit;

  // Solinas fold mod p = 2^256 - (2^32 + 977)
  uint64_t s[5];
  unsigned __int128 f = static_cast<unsigned __int128>(t[0]) +
                        static_cast<unsigned __int128>(t[4]) * SECP_K_FOLD;
  s[0] = static_cast<uint64_t>(f);
  f = (f >> 64) + t[1] + static_cast<unsigned __int128>(t[5]) * SECP_K_FOLD;
  s[1] = static_cast<uint64_t>(f);
  f = (f >> 64) + t[2] + static_cast<unsigned __int128>(t[6]) * SECP_K_FOLD;
  s[2] = static_cast<uint64_t>(f);
  f = (f >> 64) + t[3] + static_cast<unsigned __int128>(t[7]) * SECP_K_FOLD;
  s[3] = static_cast<uint64_t>(f);
  s[4] = static_cast<uint64_t>(f >> 64);

  U256 r;
  f = static_cast<unsigned __int128>(s[0]) +
      static_cast<unsigned __int128>(s[4]) * SECP_K_FOLD;
  r.d[0] = static_cast<uint64_t>(f);
  f = (f >> 64) + s[1];
  r.d[1] = static_cast<uint64_t>(f);
  f = (f >> 64) + s[2];
  r.d[2] = static_cast<uint64_t>(f);
  f = (f >> 64) + s[3];
  r.d[3] = static_cast<uint64_t>(f);
  uint64_t top = static_cast<uint64_t>(f >> 64);

  if (top) {
    f = static_cast<unsigned __int128>(r.d[0]) +
        static_cast<unsigned __int128>(top) * SECP_K_FOLD;
    r.d[0] = static_cast<uint64_t>(f);
    f = (f >> 64) + r.d[1];
    r.d[1] = static_cast<uint64_t>(f);
    f = (f >> 64) + r.d[2];
    r.d[2] = static_cast<uint64_t>(f);
    f = (f >> 64) + r.d[3];
    r.d[3] = static_cast<uint64_t>(f);
  }
  if (fe_gte_p(r)) {
    r = subU256(r, SECP_P);
  }
  return r;
#else
  return fe_mul(a, a);
#endif
}

// Addition chain for x^(p-2) mod p
U256 fe_inv(const U256& x) {
  U256 x2 = fe_mul(fe_sqr(x), x);
  U256 x3 = fe_mul(fe_sqr(x2), x);
  U256 t = x3;
  for (int i = 0; i < 3; ++i) t = fe_sqr(t);
  U256 x6 = fe_mul(t, x3);
  t = x6;
  for (int i = 0; i < 3; ++i) t = fe_sqr(t);
  U256 x9 = fe_mul(t, x3);
  t = x9;
  for (int i = 0; i < 2; ++i) t = fe_sqr(t);
  U256 x11 = fe_mul(t, x2);
  t = x11;
  for (int i = 0; i < 11; ++i) t = fe_sqr(t);
  U256 x22 = fe_mul(t, x11);
  t = x22;
  for (int i = 0; i < 22; ++i) t = fe_sqr(t);
  U256 x44 = fe_mul(t, x22);
  t = x44;
  for (int i = 0; i < 44; ++i) t = fe_sqr(t);
  U256 x88 = fe_mul(t, x44);
  t = x88;
  for (int i = 0; i < 88; ++i) t = fe_sqr(t);
  U256 x176 = fe_mul(t, x88);
  t = x176;
  for (int i = 0; i < 44; ++i) t = fe_sqr(t);
  U256 x220 = fe_mul(t, x44);
  t = x220;
  for (int i = 0; i < 3; ++i) t = fe_sqr(t);
  U256 x223 = fe_mul(t, x3);

  t = x223;
  for (int i = 0; i < 23; ++i) t = fe_sqr(t);
  t = fe_mul(t, x22);
  for (int i = 0; i < 5; ++i) t = fe_sqr(t);
  t = fe_mul(t, x);
  for (int i = 0; i < 3; ++i) t = fe_sqr(t);
  t = fe_mul(t, x2);
  for (int i = 0; i < 2; ++i) t = fe_sqr(t);
  return fe_mul(t, x);
}

struct AffinePt {
  U256 x;
  U256 y;
  bool infinity;
};

AffinePt ecDouble(const AffinePt& p) {
  if (p.infinity || isZeroU256(p.y)) return AffinePt{{}, {}, true};
  U256 x2 = fe_sqr(p.x);
  U256 threeX2 = fe_add(fe_add(x2, x2), x2);
  U256 twoY = fe_add(p.y, p.y);
  U256 lam = fe_mul(threeX2, fe_inv(twoY));
  U256 x3 = fe_sub(fe_sub(fe_sqr(lam), p.x), p.x);
  U256 y3 = fe_sub(fe_mul(lam, fe_sub(p.x, x3)), p.y);
  return AffinePt{x3, y3, false};
}

AffinePt ecAdd(const AffinePt& p, const AffinePt& q) {
  if (p.infinity) return q;
  if (q.infinity) return p;
  if (compareU256(p.x, q.x) == 0) {
    if (compareU256(p.y, q.y) == 0) return ecDouble(p);
    return AffinePt{{}, {}, true};
  }
  U256 dx = fe_sub(q.x, p.x);
  U256 dy = fe_sub(q.y, p.y);
  U256 lam = fe_mul(dy, fe_inv(dx));
  U256 x3 = fe_sub(fe_sub(fe_sqr(lam), p.x), q.x);
  U256 y3 = fe_sub(fe_mul(lam, fe_sub(p.x, x3)), p.y);
  return AffinePt{x3, y3, false};
}

// 4-bit windowed precomputed table for fast k * G (64 windows * 15 non-zero digits)
struct GWindowTable {
  AffinePt pts[64][16];

  GWindowTable() {
    AffinePt base{SECP_GX, SECP_GY, false};
    for (int w = 0; w < 64; ++w) {
      pts[w][0] = AffinePt{{}, {}, true};
      pts[w][1] = base;
      for (int d = 2; d < 16; ++d) {
        pts[w][d] = ecAdd(pts[w][d - 1], base);
      }
      if (w + 1 < 64) {
        for (int s = 0; s < 4; ++s) {
          base = ecDouble(base);
        }
      }
    }
  }
};

const GWindowTable& getGWindowTable() {
  static GWindowTable table;
  return table;
}

AffinePt ecMulG(const U256& scalar) {
  const auto& table = getGWindowTable();
  AffinePt res{{}, {}, true};
  int bits = bitLengthU256(scalar);
  int windows = (bits + 3) >> 2;
  for (int w = 0; w < windows; ++w) {
    int shift = (w & 15) * 4;
    int limb = w >> 4;
    uint32_t nib = static_cast<uint32_t>((scalar.d[limb] >> shift) & 0xfULL);
    if (nib != 0) {
      res = res.infinity ? table.pts[w][nib] : ecAdd(res, table.pts[w][nib]);
    }
  }
  return res;
}

// --- SHA-256 + RIPEMD-160 ---

constexpr uint32_t SHA256_K[64] = {
    0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
    0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
    0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
    0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
    0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
    0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
    0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
    0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u,
};

constexpr uint8_t RMD_R1[80] = {
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8,
    3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12,
    1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2,
    4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13,
};

constexpr uint8_t RMD_R2[80] = {
    5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12,
    6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2,
    15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13,
    8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14,
    12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11,
};

constexpr uint8_t RMD_S1[80] = {
    11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8,
    7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12,
    11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5,
    11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12,
    9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6,
};

constexpr uint8_t RMD_S2[80] = {
    8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6,
    9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11,
    9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5,
    15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8,
    8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11,
};

inline uint32_t rotr32(uint32_t x, uint32_t n) {
  return (x >> n) | (x << (32 - n));
}

inline uint32_t rotl32(uint32_t x, uint32_t n) {
  return (x << n) | (x >> (32 - n));
}

inline uint32_t swap32(uint32_t x) {
  return ((x & 0xffu) << 24) | ((x & 0xff00u) << 8) | ((x >> 8) & 0xff00u) | ((x >> 24) & 0xffu);
}

void sha256_single_block_portable(const uint32_t w16[16], uint32_t outDigest8[8]) {
  uint32_t w[64];
  for (int i = 0; i < 16; ++i) w[i] = w16[i];
  for (int i = 16; i < 64; ++i) {
    uint32_t s0w = w[i - 15];
    uint32_t s0 = rotr32(s0w, 7) ^ rotr32(s0w, 18) ^ (s0w >> 3);
    uint32_t s1w = w[i - 2];
    uint32_t s1 = rotr32(s1w, 17) ^ rotr32(s1w, 19) ^ (s1w >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }

  uint32_t a = 0x6a09e667u, b = 0xbb67ae85u, c = 0x3c6ef372u, d = 0xa54ff53au;
  uint32_t e = 0x510e527fu, f = 0x9b05688cu, g = 0x1f83d9abu, h = 0x5be0cd19u;

  for (int i = 0; i < 64; ++i) {
    uint32_t S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
    uint32_t ch = (e & f) ^ (~e & g);
    uint32_t temp1 = h + S1 + ch + SHA256_K[i] + w[i];
    uint32_t S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
    uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
    uint32_t temp2 = S0 + maj;
    h = g; g = f; f = e; e = d + temp1;
    d = c; c = b; b = a; a = temp1 + temp2;
  }

  outDigest8[0] = 0x6a09e667u + a;
  outDigest8[1] = 0xbb67ae85u + b;
  outDigest8[2] = 0x3c6ef372u + c;
  outDigest8[3] = 0xa54ff53au + d;
  outDigest8[4] = 0x510e527fu + e;
  outDigest8[5] = 0x9b05688cu + f;
  outDigest8[6] = 0x1f83d9abu + g;
  outDigest8[7] = 0x5be0cd19u + h;
}

void ripemd160_32bytes(const uint32_t shaDigest8[8], uint32_t out5Words[5]) {
  uint32_t m[16];
  for (int i = 0; i < 8; ++i) m[i] = swap32(shaDigest8[i]);
  m[8] = 0x80u;
  m[9] = 0; m[10] = 0; m[11] = 0; m[12] = 0; m[13] = 0;
  m[14] = 256u;
  m[15] = 0;

  uint32_t al = 0x67452301u, bl = 0xefcdab89u, cl = 0x98badcfeu, dl = 0x10325476u, el = 0xc3d2e1f0u;
  uint32_t ar = al, br = bl, cr = cl, dr = dl, er = el;

  for (int j = 0; j < 80; ++j) {
    uint32_t fl, kl, fr, kr;
    if (j < 16) {
      fl = bl ^ cl ^ dl; kl = 0x00000000u;
      fr = br ^ (cr | ~dr); kr = 0x50a28be6u;
    } else if (j < 32) {
      fl = (bl & cl) | (~bl & dl); kl = 0x5a827999u;
      fr = (br & dr) | (cr & ~dr); kr = 0x5c4dd124u;
    } else if (j < 48) {
      fl = (bl | ~cl) ^ dl; kl = 0x6ed9eba1u;
      fr = (br | ~cr) ^ dr; kr = 0x6d703ef3u;
    } else if (j < 64) {
      fl = (bl & dl) | (cl & ~dl); kl = 0x8f1bbcdcu;
      fr = (br & cr) | (~br & dr); kr = 0x7a6d76e9u;
    } else {
      fl = bl ^ (cl | ~dl); kl = 0xa953fd4eu;
      fr = br ^ cr ^ dr; kr = 0x00000000u;
    }

    uint32_t tl = rotl32(al + fl + m[RMD_R1[j]] + kl, RMD_S1[j]) + el;
    al = el; el = dl; dl = rotl32(cl, 10); cl = bl; bl = tl;

    uint32_t tr = rotl32(ar + fr + m[RMD_R2[j]] + kr, RMD_S2[j]) + er;
    ar = er; er = dr; dr = rotl32(cr, 10); cr = br; br = tr;
  }

  out5Words[0] = 0xefcdab89u + cl + dr;
  out5Words[1] = 0x98badcfeu + dl + er;
  out5Words[2] = 0x10325476u + el + ar;
  out5Words[3] = 0xc3d2e1f0u + al + br;
  out5Words[4] = 0x67452301u + bl + cr;
}

// --- Batch Affine Cursor ---

struct BatchPrecomp {
  int batchSize;
  std::vector<U256> offX;
  std::vector<U256> offY;
  U256 strideX;
  U256 strideY;

  explicit BatchPrecomp(int sz) : batchSize(sz), offX(sz), offY(sz) {
    AffinePt g{SECP_GX, SECP_GY, false};
    AffinePt pt = g;
    for (int i = 1; i < sz; ++i) {
      offX[i] = pt.x;
      offY[i] = pt.y;
      pt = ecAdd(pt, g);
    }
    strideX = pt.x;
    strideY = pt.y;
  }
};

const BatchPrecomp& getSharedPrecomp(int batchSize) {
  static BatchPrecomp p1024(1024);
  static BatchPrecomp p2048(2048);
  return batchSize <= 1024 ? p1024 : p2048;
}

class BatchAffineCursorNative {
 private:
  const BatchPrecomp& pre_;
  int batchSize_;
  std::vector<U256> dx_;
  std::vector<U256> pref_;
  std::vector<uint8_t> zeroMask_;

 public:
  std::vector<U256> xs;
  std::vector<U256> ys;

  explicit BatchAffineCursorNative(int batchSize)
      : pre_(getSharedPrecomp(batchSize)),
        batchSize_(pre_.batchSize),
        dx_(pre_.batchSize),
        pref_(pre_.batchSize),
        zeroMask_(pre_.batchSize, 0),
        xs(pre_.batchSize),
        ys(pre_.batchSize) {}

  void initAt(const U256& startKey, int activeCount) {
    int n = std::min(batchSize_, activeCount);
    if (n <= 0) return;

    AffinePt p0 = ecMulG(startKey);
    const U256 x0 = p0.x;
    const U256 y0 = p0.y;
    xs[0] = x0;
    ys[0] = y0;
    if (n == 1) return;

    bool hasEdge = false;
    U256 running = u256FromU64(1);

    for (int i = 1; i < n; ++i) {
      U256 diff = fe_sub(pre_.offX[i], x0);
      if (isZeroU256(diff)) {
        zeroMask_[i] = 1;
        hasEdge = true;
        dx_[i] = u256FromU64(1);
      } else {
        zeroMask_[i] = 0;
        dx_[i] = diff;
      }
      running = fe_mul(running, dx_[i]);
      pref_[i] = running;
    }

    U256 inv = fe_inv(pref_[n - 1]);
    for (int i = n - 1; i >= 1; --i) {
      U256 invDx = i > 1 ? fe_mul(inv, pref_[i - 1]) : inv;
      inv = fe_mul(inv, dx_[i]);

      if (hasEdge && zeroMask_[i]) {
        AffinePt fallback = ecMulG(addU256(startKey, u256FromU64(static_cast<uint64_t>(i))));
        xs[i] = fallback.x;
        ys[i] = fallback.y;
        continue;
      }

      const U256& ox = pre_.offX[i];
      const U256& oy = pre_.offY[i];
      U256 dy = fe_sub(oy, y0);
      U256 lam = fe_mul(dy, invDx);
      U256 x3 = fe_sub(fe_sub(fe_sqr(lam), x0), ox);
      U256 y3 = fe_sub(fe_mul(lam, fe_sub(x0, x3)), y0);
      xs[i] = x3;
      ys[i] = y3;
    }
  }

  void stepBatch(int activeCount, const U256& nextBaseKey) {
    int n = std::min(batchSize_, activeCount);
    if (n <= 0) return;

    const U256& sx = pre_.strideX;
    const U256& sy = pre_.strideY;
    bool hasEdge = false;
    U256 running = u256FromU64(1);

    for (int i = 0; i < n; ++i) {
      U256 diff = fe_sub(sx, xs[i]);
      if (isZeroU256(diff)) {
        zeroMask_[i] = 1;
        hasEdge = true;
        dx_[i] = u256FromU64(1);
      } else {
        zeroMask_[i] = 0;
        dx_[i] = diff;
      }
      running = fe_mul(running, dx_[i]);
      pref_[i] = running;
    }

    U256 inv = fe_inv(pref_[n - 1]);
    for (int i = n - 1; i >= 0; --i) {
      U256 invDx = i > 0 ? fe_mul(inv, pref_[i - 1]) : inv;
      inv = fe_mul(inv, dx_[i]);

      if (hasEdge && zeroMask_[i]) {
        AffinePt fallback = ecMulG(addU256(nextBaseKey, u256FromU64(static_cast<uint64_t>(i))));
        xs[i] = fallback.x;
        ys[i] = fallback.y;
        continue;
      }

      const U256 xi = xs[i];
      const U256 yi = ys[i];
      U256 dy = fe_sub(sy, yi);
      U256 lam = fe_mul(dy, invDx);
      U256 x3 = fe_sub(fe_sub(fe_sqr(lam), xi), sx);
      U256 y3 = fe_sub(fe_mul(lam, fe_sub(xi, x3)), yi);
      xs[i] = x3;
      ys[i] = y3;
    }
  }

  int batchSize() const { return batchSize_; }
};

// --- Feistel Zero-Overlap Permutation (matching feistelPermutation.ts) ---

U256 choosePermutationBlockSize(const U256& totalKeys) {
  if (compareU256(totalKeys, u256FromU64(1024)) <= 0) return u256FromU64(1);
  if (compareU256(totalKeys, u256FromU64(65536)) <= 0) return u256FromU64(64);
  return u256FromU64(16384);
}

U256 computeTotalBlocks(const U256& totalKeys, const U256& blockSize) {
  U256 num = subU256(addU256(totalKeys, blockSize), u256FromU64(1));
  U256 q, r;
  divModU256(num, blockSize, q, r);
  return q;
}

U256 mixFeistelRound(const U256& right, uint64_t round, uint64_t seed, int halfBits) {
  uint64_t r64 = right.d[0];
  uint64_t z = r64 ^ seed ^ (round * 0x9e3779b97f4a7c15ULL);
  z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
  z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
  z = z ^ (z >> 31);
  uint64_t mixed = z ^ (z >> 17) ^ (z >> 33);
  return maskLowBitsU256(u256FromU64(mixed), halfBits);
}

U256 permuteIndex(const U256& index, const U256& domainSize, uint64_t seed) {
  if (compareU256(domainSize, u256FromU64(1)) <= 0) return u256FromU64(0);
  U256 maxVal = subU256(domainSize, u256FromU64(1));
  int bits = std::max(1, bitLengthU256(maxVal));
  int halfBits = std::max(1, (bits + 1) / 2);

  U256 val = index;
  do {
    U256 left = maskLowBitsU256(shrU256(val, halfBits), halfBits);
    U256 right = maskLowBitsU256(val, halfBits);
    for (uint64_t r = 0; r < 4; ++r) {
      U256 f = mixFeistelRound(right, r, seed, halfBits);
      U256 nextRight = xorU256(left, f);
      left = right;
      right = nextRight;
    }
    val = orU256(shlU256(left, halfBits), right);
  } while (compareU256(val, domainSize) >= 0);
  return val;
}

int computeBucketIndex(const U256& key, const U256& rangeStart, const U256& rangeEnd) {
  if (compareU256(key, rangeStart) <= 0) return 0;
  if (compareU256(key, rangeEnd) >= 0) return 99;
  U256 span = subU256(rangeEnd, rangeStart);
  if (isZeroU256(span)) return 0;
  U256 offset = subU256(key, rangeStart);
  int bits = bitLengthU256(span);
  int shift = std::max(0, bits - 32);
  uint64_t spanTop = shrU256(span, shift).d[0];
  uint64_t offTop = shrU256(offset, shift).d[0];
  if (spanTop == 0) return 0;
  uint64_t bucket = (offTop * 100ULL) / (spanTop + 1ULL);
  return static_cast<int>(std::min<uint64_t>(99ULL, bucket));
}

// Fast 64-bit SplitMix/Xoshiro RNG for RANDOM mode bursts
struct FastPrng {
  uint64_t s[4];

  void seedFromDevice(int workerIndex) {
    std::random_device rd;
    uint64_t base = (static_cast<uint64_t>(rd()) << 32) ^ static_cast<uint64_t>(rd()) ^
                    static_cast<uint64_t>(std::chrono::high_resolution_clock::now().time_since_epoch().count()) ^
                    (static_cast<uint64_t>(workerIndex + 1) * 0x9e3779b97f4a7c15ULL);
    auto nextSplitMix = [&]() -> uint64_t {
      base += 0x9e3779b97f4a7c15ULL;
      uint64_t z = base;
      z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
      z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
      return z ^ (z >> 31);
    };
    s[0] = nextSplitMix();
    s[1] = nextSplitMix();
    s[2] = nextSplitMix();
    s[3] = nextSplitMix();
  }

  inline uint64_t nextU64() {
    const uint64_t result = rotl64(s[1] * 5, 7) * 9;
    const uint64_t t = s[1] << 17;
    s[2] ^= s[0];
    s[3] ^= s[1];
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    s[3] = rotl64(s[3], 45);
    return result;
  }

  static inline uint64_t rotl64(uint64_t x, int k) {
    return (x << k) | (x >> (64 - k));
  }

  U256 randomInRange(const U256& startKey, const U256& endKey) {
    if (compareU256(endKey, startKey) <= 0) return startKey;
    U256 span = addU256(subU256(endKey, startKey), u256FromU64(1));
    int bits = bitLengthU256(span);
    while (true) {
      U256 cand{{nextU64(), nextU64(), nextU64(), nextU64()}};
      cand = maskLowBitsU256(cand, bits);
      if (compareU256(cand, span) < 0) {
        return addU256(startKey, cand);
      }
    }
  }
};

} // namespace

// --- Public Helper Implementations ---

int compareU256(const U256& a, const U256& b) {
  for (int i = 3; i >= 0; --i) {
    if (a.d[i] < b.d[i]) return -1;
    if (a.d[i] > b.d[i]) return 1;
  }
  return 0;
}

U256 addU256(const U256& a, const U256& b) {
#if defined(__SIZEOF_INT128__)
  U256 r;
  unsigned __int128 acc = static_cast<unsigned __int128>(a.d[0]) + b.d[0];
  r.d[0] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + a.d[1] + b.d[1];
  r.d[1] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + a.d[2] + b.d[2];
  r.d[2] = static_cast<uint64_t>(acc);
  acc = (acc >> 64) + a.d[3] + b.d[3];
  r.d[3] = static_cast<uint64_t>(acc);
  return r;
#else
  U256 r;
  uint64_t carry = 0;
  for (int i = 0; i < 4; ++i) {
    uint64_t s = a.d[i] + b.d[i];
    uint64_t c1 = s < a.d[i] ? 1ULL : 0ULL;
    uint64_t s2 = s + carry;
    uint64_t c2 = s2 < s ? 1ULL : 0ULL;
    r.d[i] = s2;
    carry = c1 + c2;
  }
  return r;
#endif
}

U256 subU256(const U256& a, const U256& b) {
  U256 r;
  uint64_t borrow = 0;
  for (int i = 0; i < 4; ++i) {
    uint64_t bi = b.d[i] + borrow;
    uint64_t b1 = bi < b.d[i] ? 1ULL : 0ULL;
    uint64_t b2 = a.d[i] < bi ? 1ULL : 0ULL;
    r.d[i] = a.d[i] - bi;
    borrow = b1 + b2;
  }
  return r;
}

bool parseHexU256(const std::string& raw, U256& out) {
  out = U256{{0, 0, 0, 0}};
  size_t pos = 0;
  while (pos < raw.size() && (raw[pos] == ' ' || raw[pos] == '\t')) pos++;
  if (pos + 1 < raw.size() && raw[pos] == '0' && (raw[pos + 1] == 'x' || raw[pos + 1] == 'X')) {
    pos += 2;
  }
  std::string hex;
  for (; pos < raw.size(); ++pos) {
    char c = raw[pos];
    if (c == ' ' || c == '\t') continue;
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) {
      return false;
    }
    hex.push_back(c);
  }
  if (hex.empty() || hex.size() > 64) return false;
  for (char c : hex) {
    uint64_t nib = (c >= '0' && c <= '9') ? (c - '0')
                 : (c >= 'a' && c <= 'f') ? (c - 'a' + 10)
                                          : (c - 'A' + 10);
    // out = (out << 4) | nib
    out.d[3] = (out.d[3] << 4) | (out.d[2] >> 60);
    out.d[2] = (out.d[2] << 4) | (out.d[1] >> 60);
    out.d[1] = (out.d[1] << 4) | (out.d[0] >> 60);
    out.d[0] = (out.d[0] << 4) | nib;
  }
  return true;
}

std::string u256ToHex(const U256& v, bool pad64) {
  static const char* HEX = "0123456789abcdef";
  std::string full(64, '0');
  for (int limb = 0; limb < 4; ++limb) {
    uint64_t val = v.d[limb];
    for (int nib = 0; nib < 16; ++nib) {
      int pos = 63 - (limb * 16 + nib);
      full[pos] = HEX[(val >> (nib * 4)) & 0xf];
    }
  }
  if (pad64) return full;
  size_t firstNonZero = full.find_first_not_of('0');
  if (firstNonZero == std::string::npos) return "0";
  return full.substr(firstNonZero);
}

void targetBytesToWords(const uint8_t hash20[20], uint32_t outWords[5]) {
  for (int i = 0; i < 5; ++i) {
    int o = i * 4;
    outWords[i] = static_cast<uint32_t>(hash20[o]) |
                  (static_cast<uint32_t>(hash20[o + 1]) << 8) |
                  (static_cast<uint32_t>(hash20[o + 2]) << 16) |
                  (static_cast<uint32_t>(hash20[o + 3]) << 24);
  }
}

void computeHash160ForAffinePoint(const U256& x, const U256& y, uint32_t outWords[5], bool useArmCrypto) {
  const uint32_t prefix = (y.d[0] & 1ULL) == 0ULL ? 0x02u : 0x03u;
  uint32_t w[16];
  // 33-byte compressed pubkey [prefix, x_bytes] packed into big-endian uint32_t words
  w[0] = (prefix << 24) | static_cast<uint32_t>((x.d[3] >> 40) & 0xffffffULL);
  w[1] = static_cast<uint32_t>((x.d[3] >> 8) & 0xffffffffULL);
  w[2] = static_cast<uint32_t>(((x.d[3] & 0xffULL) << 24) | ((x.d[2] >> 40) & 0xffffffULL));
  w[3] = static_cast<uint32_t>((x.d[2] >> 8) & 0xffffffffULL);
  w[4] = static_cast<uint32_t>(((x.d[2] & 0xffULL) << 24) | ((x.d[1] >> 40) & 0xffffffULL));
  w[5] = static_cast<uint32_t>((x.d[1] >> 8) & 0xffffffffULL);
  w[6] = static_cast<uint32_t>(((x.d[1] & 0xffULL) << 24) | ((x.d[0] >> 40) & 0xffffffULL));
  w[7] = static_cast<uint32_t>((x.d[0] >> 8) & 0xffffffffULL);
  w[8] = static_cast<uint32_t>(((x.d[0] & 0xffULL) << 24) | 0x00800000ULL);
  w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0;
  w[15] = 264u;

  uint32_t digest[8];
  if (useArmCrypto) {
    sha256_single_block_arm_crypto(w, digest);
  } else {
    sha256_single_block_portable(w, digest);
  }
  ripemd160_32bytes(digest, outWords);
}

bool derivePublicAffine(const U256& privKey, U256& outX, U256& outY) {
  if (isZeroU256(privKey)) return false;
  AffinePt pt = ecMulG(privKey);
  if (pt.infinity) return false;
  outX = pt.x;
  outY = pt.y;
  return true;
}

HardwareCapabilities detectHardwareCapabilities() {
  HardwareCapabilities caps;
  int cores = static_cast<int>(std::thread::hardware_concurrency());
#if defined(__linux__) || defined(__ANDROID__)
  long online = sysconf(_SC_NPROCESSORS_ONLN);
  if (online > cores) cores = static_cast<int>(online);
#endif
  caps.cpuCores = std::max(1, cores);

  bool sha2 = false;
#if defined(__aarch64__) && (defined(__linux__) || defined(__ANDROID__))
  if (armCryptoCompiled()) {
    unsigned long hwcap = getauxval(AT_HWCAP);
    sha2 = (hwcap & HWCAP_SHA2) != 0;
  }
  caps.is64Bit = true;
  caps.abi = "arm64-v8a";
#elif defined(__arm__)
  caps.is64Bit = false;
  caps.abi = "armeabi-v7a";
#elif defined(__x86_64__)
  caps.is64Bit = true;
  caps.abi = "x86_64";
#else
  caps.is64Bit = sizeof(void*) == 8;
  caps.abi = "portable";
#endif
  caps.hasArmCryptoSha2 = sha2;
  return caps;
}

// --- NativeScanRunner Implementation ---

struct WorkerRuntimeState {
  int workerIndex = 0;
  U256 sliceStart{};
  U256 sliceEnd{};
  U256 currentKey{};
  U256 anchorKey{};
  U256 nextCursor{};
  std::atomic<uint64_t> keysChecked{0};
  std::mutex locMutex;
};

struct NativeScanRunner::Impl {
  std::atomic<bool> running{false};
  std::atomic<bool> stopRequested{false};
  std::atomic<bool> matchFound{false};
  std::atomic<bool> completedNoMatch{false};
  std::atomic<uint64_t> sessionKeysChecked{0};
  std::atomic<int> activeWorkersRemaining{0};
  uint64_t baseKeysChecked = 0;
  uint64_t baseElapsedMillis = 0;
  std::chrono::steady_clock::time_point startTime;

  U256 matchedKey{};
  std::mutex matchMutex;
  std::mutex bucketsMutex;
  int visitedBuckets[100] = {0};
  int visitedBucketsCount = 0;

  std::vector<WorkerRuntimeState*> workerStates;
  std::vector<std::thread> threads;
  std::mutex lifecycleMutex;

  void markBuckets(const U256& fromKey, const U256& toKey, const U256& rStart, const U256& rEnd) {
    int b0 = computeBucketIndex(fromKey, rStart, rEnd);
    int b1 = computeBucketIndex(toKey, rStart, rEnd);
    if (b0 > b1) std::swap(b0, b1);
    std::lock_guard<std::mutex> lock(bucketsMutex);
    for (int b = b0; b <= b1; ++b) {
      if (visitedBuckets[b] == 0) visitedBucketsCount++;
      visitedBuckets[b]++;
    }
  }

  void joinAndClearThreads() {
    for (auto& t : threads) {
      if (t.joinable()) t.join();
    }
    threads.clear();
    for (auto* ws : workerStates) {
      delete ws;
    }
    workerStates.clear();
  }
};

NativeScanRunner::NativeScanRunner() : impl_(new Impl()) {}

NativeScanRunner::~NativeScanRunner() {
  requestStop();
  waitAndReset();
  delete impl_;
}

bool NativeScanRunner::isRunning() const {
  return impl_->running.load();
}

void NativeScanRunner::requestStop() {
  impl_->stopRequested.store(true);
}

void NativeScanRunner::waitAndReset() {
  std::lock_guard<std::mutex> lock(impl_->lifecycleMutex);
  impl_->joinAndClearThreads();
  impl_->running.store(false);
}

bool NativeScanRunner::start(
    const NativeScanConfig& config,
    uint64_t baseKeysChecked,
    uint64_t baseElapsedMillis,
    MatchCallback onMatch,
    CompleteCallback onComplete) {
  std::lock_guard<std::mutex> lock(impl_->lifecycleMutex);
  if (impl_->running.load()) return false;
  impl_->joinAndClearThreads();

  if (config.slices.empty()) return false;

  const auto caps = detectHardwareCapabilities();
  const bool useArmCrypto = caps.hasArmCryptoSha2;
  const int batchSize = config.batchSize <= 1024 ? 1024 : 2048;
  // Warm precomputed secp256k1 tables on caller thread before launching workers
  (void)getGWindowTable();
  (void)getSharedPrecomp(batchSize);

  impl_->running.store(true);
  impl_->stopRequested.store(false);
  impl_->matchFound.store(false);
  impl_->completedNoMatch.store(false);
  impl_->sessionKeysChecked.store(0);
  impl_->activeWorkersRemaining.store(static_cast<int>(config.slices.size()));
  impl_->baseKeysChecked = baseKeysChecked;
  impl_->baseElapsedMillis = baseElapsedMillis;
  impl_->startTime = std::chrono::steady_clock::now();
  impl_->matchedKey = U256{{0, 0, 0, 0}};
  {
    std::lock_guard<std::mutex> bLock(impl_->bucketsMutex);
    std::memset(impl_->visitedBuckets, 0, sizeof(impl_->visitedBuckets));
    impl_->visitedBucketsCount = 0;
  }

  const uint32_t t0 = config.targetWords[0];
  const uint32_t t1 = config.targetWords[1];
  const uint32_t t2 = config.targetWords[2];
  const uint32_t t3 = config.targetWords[3];
  const uint32_t t4 = config.targetWords[4];

  const U256 totalRangeKeys = addU256(subU256(config.rangeEnd, config.rangeStart), u256FromU64(1));
  const U256 permBlockSize = choosePermutationBlockSize(totalRangeKeys);
  const U256 permTotalBlocks = computeTotalBlocks(totalRangeKeys, permBlockSize);
  const uint64_t numSlices = static_cast<uint64_t>(config.slices.size());

  for (const auto& slice : config.slices) {
    auto* ws = new WorkerRuntimeState();
    ws->workerIndex = slice.workerIndex;
    ws->sliceStart = slice.startKey;
    ws->sliceEnd = slice.endKey;
    ws->currentKey = slice.startKey;
    ws->anchorKey = slice.startKey;
    ws->nextCursor = slice.cursorKey;
    ws->keysChecked.store(slice.keysCheckedBase);
    impl_->workerStates.push_back(ws);
  }

  for (size_t idx = 0; idx < config.slices.size(); ++idx) {
    const auto slice = config.slices[idx];
    WorkerRuntimeState* ws = impl_->workerStates[idx];

    impl_->threads.emplace_back([=, this]() {
      BatchAffineCursorNative cursor(batchSize);
      uint32_t cand[5];
      uint64_t localPending = 0;

      auto flushProgress = [&](const U256& curKey, const U256& anchorKey, const U256& nextCur) {
        if (localPending > 0) {
          ws->keysChecked.fetch_add(localPending, std::memory_order_relaxed);
          impl_->sessionKeysChecked.fetch_add(localPending, std::memory_order_relaxed);
          localPending = 0;
        }
        {
          std::lock_guard<std::mutex> lLock(ws->locMutex);
          ws->currentKey = curKey;
          ws->anchorKey = anchorKey;
          ws->nextCursor = nextCur;
        }
        impl_->markBuckets(anchorKey, curKey, config.rangeStart, config.rangeEnd);
      };

      auto scanWindow = [&](const U256& winStart, const U256& winEnd, const U256& logicalBlock) -> bool {
        U256 remFirst = addU256(subU256(winEnd, winStart), u256FromU64(1));
        int activeCount =
            compareU256(remFirst, u256FromU64(static_cast<uint64_t>(batchSize))) < 0
                ? static_cast<int>(remFirst.d[0])
                : batchSize;

        cursor.initAt(winStart, activeCount);
        U256 baseKey = winStart;
        int batchesSinceFlush = 0;

        while (!impl_->stopRequested.load(std::memory_order_relaxed) &&
               !impl_->matchFound.load(std::memory_order_relaxed) &&
               compareU256(baseKey, winEnd) <= 0) {
          for (int i = 0; i < activeCount; ++i) {
            computeHash160ForAffinePoint(cursor.xs[i], cursor.ys[i], cand, useArmCrypto);
            if (cand[0] == t0 && cand[1] == t1 && cand[2] == t2 && cand[3] == t3 && cand[4] == t4) {
              U256 matched = addU256(baseKey, u256FromU64(static_cast<uint64_t>(i)));
              localPending += static_cast<uint64_t>(i + 1);
              flushProgress(matched, winStart, matched);
              if (!impl_->matchFound.exchange(true)) {
                {
                  std::lock_guard<std::mutex> mLock(impl_->matchMutex);
                  impl_->matchedKey = matched;
                }
                impl_->stopRequested.store(true);
                impl_->running.store(false);
                auto elapsed = static_cast<uint64_t>(
                    std::chrono::duration_cast<std::chrono::milliseconds>(
                        std::chrono::steady_clock::now() - impl_->startTime)
                        .count());
                uint64_t totalKeys = impl_->baseKeysChecked + impl_->sessionKeysChecked.load();
                if (onMatch) {
                  onMatch(u256ToHex(matched, true), totalKeys, impl_->baseElapsedMillis + elapsed);
                }
              }
              return true;
            }
          }

          localPending += static_cast<uint64_t>(activeCount);
          U256 lastKey = addU256(baseKey, u256FromU64(static_cast<uint64_t>(activeCount - 1)));
          batchesSinceFlush++;
          if (batchesSinceFlush >= 8) {
            U256 nextCur =
                config.strategy == Strategy::ZERO_OVERLAP
                    ? logicalBlock
                    : addU256(lastKey, u256FromU64(1));
            flushProgress(lastKey, winStart, nextCur);
            batchesSinceFlush = 0;
          }

          U256 nextBase = addU256(baseKey, u256FromU64(static_cast<uint64_t>(activeCount)));
          if (compareU256(nextBase, winEnd) > 0) {
            U256 nextCur =
                config.strategy == Strategy::ZERO_OVERLAP
                    ? addU256(logicalBlock, u256FromU64(numSlices))
                    : addU256(lastKey, u256FromU64(1));
            flushProgress(lastKey, winStart, nextCur);
            break;
          }

          U256 rem = addU256(subU256(winEnd, nextBase), u256FromU64(1));
          activeCount =
              compareU256(rem, u256FromU64(static_cast<uint64_t>(batchSize))) < 0
                  ? static_cast<int>(rem.d[0])
                  : batchSize;
          cursor.stepBatch(activeCount, nextBase);
          baseKey = nextBase;
        }

        if (localPending > 0) {
          U256 nextCur =
              config.strategy == Strategy::ZERO_OVERLAP
                  ? logicalBlock
                  : addU256(baseKey, u256FromU64(1));
          flushProgress(baseKey, winStart, nextCur);
        }
        return false;
      };

      if (config.strategy == Strategy::ZERO_OVERLAP) {
        U256 logicalIdx = slice.cursorKey;
        U256 step = u256FromU64(numSlices);
        while (!impl_->stopRequested.load(std::memory_order_relaxed) &&
               !impl_->matchFound.load(std::memory_order_relaxed) &&
               compareU256(logicalIdx, permTotalBlocks) < 0) {
          U256 permuted = permuteIndex(logicalIdx, permTotalBlocks, config.permutationSeed);
          U256 blockStart = addU256(config.rangeStart, mulU256Low(permuted, permBlockSize));
          U256 rawEnd = subU256(addU256(blockStart, permBlockSize), u256FromU64(1));
          U256 blockEnd = compareU256(rawEnd, config.rangeEnd) > 0 ? config.rangeEnd : rawEnd;
          if (scanWindow(blockStart, blockEnd, logicalIdx)) {
            break;
          }
          if (!impl_->stopRequested.load(std::memory_order_relaxed)) {
            logicalIdx = addU256(logicalIdx, step);
          }
        }
      } else if (config.strategy == Strategy::RANDOM) {
        FastPrng prng;
        prng.seedFromDevice(slice.workerIndex);
        U256 span = addU256(subU256(config.rangeEnd, config.rangeStart), u256FromU64(1));
        uint64_t burstLen = compareU256(span, u256FromU64(256)) <= 0
                                ? 1ULL
                                : compareU256(span, u256FromU64(8192)) <= 0
                                      ? 64ULL
                                      : 16384ULL;
        U256 burstSub = u256FromU64(burstLen - 1ULL);
        while (!impl_->stopRequested.load(std::memory_order_relaxed) &&
               !impl_->matchFound.load(std::memory_order_relaxed)) {
          U256 anchor = prng.randomInRange(config.rangeStart, config.rangeEnd);
          U256 rawEnd = addU256(anchor, burstSub);
          U256 clampedEnd = compareU256(rawEnd, config.rangeEnd) > 0 ? config.rangeEnd : rawEnd;
          if (scanWindow(anchor, clampedEnd, u256FromU64(0))) {
            break;
          }
        }
      } else {
        U256 startFrom = compareU256(slice.cursorKey, slice.startKey) > 0 ? slice.cursorKey : slice.startKey;
        if (compareU256(startFrom, slice.endKey) <= 0) {
          scanWindow(startFrom, slice.endKey, u256FromU64(0));
        }
      }

      if (impl_->activeWorkersRemaining.fetch_sub(1) == 1) {
        if (!impl_->matchFound.load()) {
          bool wasStopped = impl_->stopRequested.load();
          impl_->completedNoMatch.store(!wasStopped);
          impl_->running.store(false);
          auto elapsed = static_cast<uint64_t>(
              std::chrono::duration_cast<std::chrono::milliseconds>(
                  std::chrono::steady_clock::now() - impl_->startTime)
                  .count());
          uint64_t totalKeys = impl_->baseKeysChecked + impl_->sessionKeysChecked.load();
          if (onComplete) {
            onComplete(wasStopped, totalKeys, impl_->baseElapsedMillis + elapsed);
          }
        }
      }
    });
  }

  return true;
}

NativeScanSnapshot NativeScanRunner::getSnapshot() const {
  NativeScanSnapshot snap;
  snap.running = impl_->running.load();
  snap.matchFound = impl_->matchFound.load();
  snap.completedNoMatch = impl_->completedNoMatch.load();
  snap.stopped = !snap.running && !snap.matchFound && !snap.completedNoMatch;

  uint64_t sessKeys = impl_->sessionKeysChecked.load();
  snap.totalKeysChecked = impl_->baseKeysChecked + sessKeys;

  auto now = std::chrono::steady_clock::now();
  uint64_t sessElapsed = static_cast<uint64_t>(
      std::chrono::duration_cast<std::chrono::milliseconds>(now - impl_->startTime).count());
  if (sessElapsed == 0) sessElapsed = 1;
  snap.elapsedMillis = impl_->baseElapsedMillis + sessElapsed;
  snap.keysPerSecond = (static_cast<double>(sessKeys) * 1000.0) / static_cast<double>(sessElapsed);

  {
    std::lock_guard<std::mutex> mLock(impl_->matchMutex);
    snap.matchedKey = impl_->matchedKey;
  }
  {
    std::lock_guard<std::mutex> bLock(impl_->bucketsMutex);
    std::memcpy(snap.visitedBuckets, impl_->visitedBuckets, sizeof(snap.visitedBuckets));
    snap.visitedBucketsCount = impl_->visitedBucketsCount;
  }

  for (auto* ws : impl_->workerStates) {
    WorkerProgressSnapshot wp;
    wp.workerIndex = ws->workerIndex;
    wp.sliceStart = ws->sliceStart;
    wp.sliceEnd = ws->sliceEnd;
    wp.keysChecked = ws->keysChecked.load();
    {
      std::lock_guard<std::mutex> lLock(ws->locMutex);
      wp.currentKey = ws->currentKey;
      wp.anchorKey = ws->anchorKey;
      wp.nextCursor = ws->nextCursor;
    }
    snap.workers.push_back(wp);
  }
  return snap;
}

} // namespace btcpuzzle
