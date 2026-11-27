(function() {
	// node_modules/@noble/hashes/_u64.js
	const fromNumH = (n) => n / 2 ** 32 | 0;
	const fromNumL = (n) => n >>> 0;
	function setU64FromNum(view, byteOffset, n, isLE) {
		const h = fromNumH(n);
		const l = fromNumL(n);
		view.setUint32(byteOffset, isLE ? l : h, isLE);
		view.setUint32(byteOffset + 4, isLE ? h : l, isLE);
	}
	// node_modules/@noble/hashes/utils.js
	/**
	* Checks if something is Uint8Array. Be careful: nodejs Buffer will return true.
	* @param a - value to test
	* @returns `true` when the value is a Uint8Array-compatible view.
	* @example
	* Check whether a value is a Uint8Array-compatible view.
	* ```ts
	* isBytes(new Uint8Array([1, 2, 3]));
	* ```
	*/
	function isBytes$1(a) {
		return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
	}
	const atitle$1 = (title) => title ? `"${title}" ` : "";
	/**
	* Asserts something is a non-negative integer.
	* @param n - number to validate
	* @param title - label included in thrown errors
	* @returns The validated number.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate a non-negative integer option.
	* ```ts
	* anumber(32, 'length');
	* ```
	*/
	function anumber$1(n, title = "") {
		if (typeof n !== "number") throw new TypeError(atitle$1(title) + "expected number, got " + typeof n);
		if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(atitle$1(title) + "expected integer >= 0, got " + n);
		return n;
	}
	/**
	* Asserts something is Uint8Array.
	* @param value - value to validate
	* @param length - optional exact length constraint
	* @param title - label included in thrown errors
	* @returns The validated byte array.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate that a value is a byte array.
	* ```ts
	* abytes(new Uint8Array([1, 2, 3]));
	* ```
	*/
	function abytes$1(value, length, title = "") {
		if (isBytes$1(value) && (length === void 0 || value.length === length)) return value;
		if (length !== void 0) anumber$1(length, "length");
		const bytes = isBytes$1(value);
		const ofLen = length !== void 0 ? ` of length ${length}` : "";
		const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
		const message = atitle$1(title) + "expected Uint8Array" + ofLen + ", got " + got;
		if (!bytes) throw new TypeError(message);
		throw new RangeError(message);
	}
	/**
	* Asserts something is a wrapped hash constructor.
	* @param h - hash constructor to validate
	* @throws On wrong argument types or invalid hash wrapper shape. {@link TypeError}
	* @throws On invalid hash metadata ranges or values. {@link RangeError}
	* @throws If the hash metadata allows empty outputs or block sizes. {@link Error}
	* @example
	* Validate a callable hash wrapper.
	* ```ts
	* import { ahash } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* ahash(sha256);
	* ```
	*/
	function ahash(h) {
		if (typeof h !== "function" || typeof h.create !== "function") throw new TypeError("expected hash wrapped by utils.createHasher");
		anumber$1(h.outputLen);
		anumber$1(h.blockLen);
		if (h.outputLen < 1 || h.blockLen < 1) throw new Error("hash blockLen / outputLen must be >= 1");
	}
	const aobject$1 = (value, label) => {
		if (value === null || typeof value !== "object" || Array.isArray(value)) throw new TypeError((label === "object" ? "" : `"${label}" `) + "expected object, got type=" + typeof value);
	};
	const aopts = (value, label) => {
		aobject$1(value, label);
		const proto = Object.getPrototypeOf(value);
		if (proto !== Object.prototype && proto !== null) throw new TypeError(`"${label}" expected plain object`);
		if (Object.hasOwn(value, "__proto__")) throw new TypeError(`"${label}.__proto__" is not allowed`);
	};
	/**
	* Asserts a hash instance has not been destroyed or finished.
	* @param instance - hash instance to validate
	* @param checkFinished - whether to reject finalized instances
	* @throws If the hash instance has already been destroyed or finalized. {@link Error}
	* @example
	* Validate that a hash instance is still usable.
	* ```ts
	* import { aexists } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const hash = sha256.create();
	* aexists(hash);
	* ```
	*/
	function aexists(instance, checkFinished = true) {
		if (instance.destroyed) throw new Error("hash was destroyed");
		if (checkFinished && instance.finished) throw new Error("digest() was already called");
	}
	/**
	* Asserts output is a sufficiently-sized byte array.
	* @param out - destination buffer
	* @param instance - hash instance providing output length
	* Oversized buffers are allowed; downstream code only promises to fill the first `outputLen` bytes.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate a caller-provided digest buffer.
	* ```ts
	* import { aoutput } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const hash = sha256.create();
	* aoutput(new Uint8Array(hash.outputLen), hash);
	* ```
	*/
	function aoutput(out, instance) {
		abytes$1(out, void 0, "output");
		const min = instance.outputLen;
		if (!(out.length >= min)) throw new RangeError("\"output\" expected length >= " + min);
	}
	/**
	* Zeroizes typed arrays in place. Warning: JS provides no guarantees.
	* @param arrays - arrays to overwrite with zeros
	* @example
	* Zeroize sensitive buffers in place.
	* ```ts
	* clean(new Uint8Array([1, 2, 3]));
	* ```
	*/
	function clean(...arrays) {
		for (let i = 0; i < arrays.length; i++) arrays[i].fill(0);
	}
	/**
	* Creates a DataView for byte-level manipulation.
	* @param arr - source typed array
	* @returns DataView over the same buffer region.
	* @example
	* Create a DataView over an existing buffer.
	* ```ts
	* createView(new Uint8Array(4));
	* ```
	*/
	function createView(arr) {
		return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
	}
	/**
	* Rotate-right operation for uint32 values.
	* @param word - source word
	* @param shift - shift amount in bits
	* @returns Rotated word.
	* @example
	* Rotate a 32-bit word to the right.
	* ```ts
	* rotr(0x12345678, 8);
	* ```
	*/
	function rotr(word, shift) {
		return word << 32 - shift | word >>> shift;
	}
	const hasHexBuiltin = /* @__PURE__ */ (() => typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function")();
	const hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
	/**
	* Convert byte array to hex string.
	* Uses the built-in function when available and assumes it matches the tested
	* fallback semantics.
	* @param bytes - bytes to encode
	* @returns Lowercase hexadecimal string.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Convert bytes to lowercase hexadecimal.
	* ```ts
	* bytesToHex(Uint8Array.from([0xca, 0xfe, 0x01, 0x23])); // 'cafe0123'
	* ```
	*/
	function bytesToHex$1(bytes) {
		abytes$1(bytes);
		if (hasHexBuiltin) return bytes.toHex();
		let hex = "";
		for (let i = 0; i < bytes.length; i++) hex += hexes[bytes[i]];
		return hex;
	}
	function asciiToBase16(ch) {
		return ch >= 48 && ch <= 57 ? ch - 48 : ch >= 65 && ch <= 70 ? ch - 55 : ch >= 97 && ch <= 102 ? ch - 87 : void 0;
	}
	/**
	* Convert hex string to byte array. Uses built-in function, when available.
	* @param hex - hexadecimal string to decode
	* @returns Decoded bytes.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Decode lowercase hexadecimal into bytes.
	* ```ts
	* hexToBytes('cafe0123'); // Uint8Array.from([0xca, 0xfe, 0x01, 0x23])
	* ```
	*/
	function hexToBytes$1(hex) {
		if (typeof hex !== "string") throw new TypeError("hex string expected, got " + typeof hex);
		if (hasHexBuiltin) try {
			return Uint8Array.fromHex(hex);
		} catch (error) {
			if (error instanceof SyntaxError) throw new RangeError(error.message);
			throw error;
		}
		const hl = hex.length;
		const al = hl / 2;
		if (hl % 2) throw new RangeError("hex string expected, got unpadded hex of length " + hl);
		const array = new Uint8Array(al);
		for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
			const n1 = asciiToBase16(hex.charCodeAt(hi));
			const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
			if (n1 === void 0 || n2 === void 0) {
				const char = hex[hi] + hex[hi + 1];
				throw new RangeError("hex string expected, got non-hex character \"" + char + "\" at index " + hi);
			}
			array[ai] = n1 * 16 + n2;
		}
		return array;
	}
	/**
	* Copies several Uint8Arrays into one.
	* @param arrays - arrays to concatenate
	* @returns Concatenated byte array.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Concatenate multiple byte arrays.
	* ```ts
	* concatBytes(new Uint8Array([1]), new Uint8Array([2]));
	* ```
	*/
	function concatBytes$1(...arrays) {
		let sum = 0;
		for (let i = 0; i < arrays.length; i++) {
			const a = arrays[i];
			abytes$1(a);
			sum += a.length;
		}
		const res = new Uint8Array(sum);
		for (let i = 0, pad = 0; i < arrays.length; i++) {
			const a = arrays[i];
			res.set(a, pad);
			pad += a.length;
		}
		return res;
	}
	/**
	* Merges default options and passed options.
	* @param defaults - base option object
	* @param opts - user overrides
	* @param title - label included in thrown override errors
	* @returns Fresh merged option object with a null prototype.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Merge user overrides onto default options.
	* ```ts
	* checkOpts({ dkLen: 32 }, { asyncTick: 10 });
	* ```
	*/
	function checkOpts(defaults, opts, title = "opts") {
		aopts(defaults, "defaults");
		if (opts !== void 0) aopts(opts, title);
		return Object.assign(Object.create(null), defaults, opts);
	}
	/**
	* Creates a callable hash function from a stateful class constructor.
	* @param hashCons - hash constructor or factory
	* @param info - optional metadata such as DER OID
	* @returns Frozen callable hash wrapper with `.create()`.
	*   Wrapper construction eagerly calls `hashCons(undefined)` once to read
	*   `outputLen` / `blockLen`, so constructor side effects happen at module
	*   init time.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Wrap a stateful hash constructor into a callable helper.
	* ```ts
	* import { createHasher } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const wrapped = createHasher(sha256.create, { oid: sha256.oid });
	* wrapped(new Uint8Array([1]));
	* ```
	*/
	function createHasher(hashCons, info = {}) {
		if (typeof hashCons !== "function") throw new TypeError("\"hashCons\" expected function, got type=" + typeof hashCons);
		info = checkOpts({}, info, "info");
		const hashC = (msg, opts) => hashCons(opts).update(msg).digest();
		const tmp = hashCons(void 0);
		hashC.outputLen = tmp.outputLen;
		hashC.blockLen = tmp.blockLen;
		hashC.canXOF = tmp.canXOF;
		hashC.create = (opts) => hashCons(opts);
		Object.assign(hashC, info);
		return Object.freeze(hashC);
	}
	/**
	* Cryptographically secure PRNG backed by `crypto.getRandomValues`.
	* @param bytesLength - number of random bytes to generate
	* @returns Random bytes.
	* The platform `getRandomValues()` implementation still defines any
	* single-call length cap, and this helper rejects oversize requests
	* with a stable library `RangeError` instead of host-specific errors.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @throws If the current runtime does not provide `crypto.getRandomValues`. {@link Error}
	* @example
	* Generate a fresh random key or nonce.
	* ```ts
	* const key = randomBytes(16);
	* ```
	*/
	function randomBytes$1(bytesLength = 32) {
		anumber$1(bytesLength, "bytesLength");
		const cr = typeof globalThis === "object" ? globalThis.crypto : null;
		if (typeof cr?.getRandomValues !== "function") throw new Error("crypto.getRandomValues must be defined");
		if (bytesLength > 65536) throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
		return cr.getRandomValues(new Uint8Array(bytesLength));
	}
	/**
	* Creates OID metadata for NIST hashes with prefix `06 09 60 86 48 01 65 03 04 02`.
	* @param suffix - final OID byte for the selected hash.
	*   The helper accepts any byte even though only the documented NIST hash
	*   suffixes are meaningful downstream.
	* @returns Object containing the DER-encoded OID.
	* @example
	* Build OID metadata for a NIST hash.
	* ```ts
	* oidNist(0x01);
	* ```
	*/
	const oidNist = (suffix) => ({ oid: Uint8Array.from([
		6,
		9,
		96,
		134,
		72,
		1,
		101,
		3,
		4,
		2,
		suffix
	]) });
	// node_modules/@noble/hashes/_md.js
	/**
	* Internal Merkle-Damgard hash utils.
	* @module
	*/
	/**
	* Shared 32-bit conditional boolean primitive reused by SHA-256, SHA-1, and MD5 `F`.
	* Returns bits from `b` when `a` is set, otherwise from `c`.
	* The XOR form is equivalent to MD5's `F(X,Y,Z) = XY v not(X)Z` because the masked terms never
	* set the same bit.
	* @param a - selector word
	* @param b - word chosen when selector bit is set
	* @param c - word chosen when selector bit is clear
	* @returns Mixed 32-bit word.
	* @example
	* Combine three words with the shared 32-bit choice primitive.
	* ```ts
	* Chi(0xffffffff, 0x12345678, 0x87654321);
	* ```
	*/
	function Chi(a, b, c) {
		return a & b ^ ~a & c;
	}
	/**
	* Shared 32-bit majority primitive reused by SHA-256 and SHA-1.
	* Returns bits shared by at least two inputs.
	* @param a - first input word
	* @param b - second input word
	* @param c - third input word
	* @returns Mixed 32-bit word.
	* @example
	* Combine three words with the shared 32-bit majority primitive.
	* ```ts
	* Maj(0xffffffff, 0x12345678, 0x87654321);
	* ```
	*/
	function Maj(a, b, c) {
		return a & b ^ a & c ^ b & c;
	}
	/**
	* Merkle-Damgard hash construction base class.
	* Could be used to create MD5, RIPEMD, SHA1, SHA2.
	* Accepts only byte-aligned `Uint8Array` input, even when the underlying spec describes bit
	* strings with partial-byte tails.
	* @param blockLen - internal block size in bytes
	* @param outputLen - digest size in bytes
	* @param padOffset - trailing length field size in bytes
	* @param isLE - whether length and state words are encoded in little-endian
	* @example
	* Use a concrete subclass to get the shared Merkle-Damgard update/digest flow.
	* ```ts
	* import { _SHA1 } from '@noble/hashes/legacy.js';
	* const hash = new _SHA1();
	* hash.update(new Uint8Array([97, 98, 99]));
	* hash.digest();
	* ```
	*/
	var HashMD = class {
		blockLen;
		outputLen;
		canXOF = false;
		padOffset;
		isLE;
		buffer;
		view;
		finished = false;
		length = 0;
		pos = 0;
		destroyed = false;
		constructor(blockLen, outputLen, padOffset, isLE) {
			this.blockLen = blockLen;
			this.outputLen = outputLen;
			this.padOffset = padOffset;
			this.isLE = isLE;
			this.buffer = new Uint8Array(blockLen);
			this.view = createView(this.buffer);
		}
		update(data) {
			aexists(this);
			abytes$1(data);
			const { view, buffer, blockLen } = this;
			const len = data.length;
			let processed = false;
			for (let pos = 0; pos < len;) {
				const take = Math.min(blockLen - this.pos, len - pos);
				if (take === blockLen) {
					const dataView = createView(data);
					for (; blockLen <= len - pos; pos += blockLen) this.process(dataView, pos);
					processed = true;
					continue;
				}
				buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
				this.pos += take;
				pos += take;
				if (this.pos === blockLen) {
					this.process(view, 0);
					this.pos = 0;
					processed = true;
				}
			}
			this.length += data.length;
			if (processed) this.roundClean();
			return this;
		}
		digestInto(out) {
			aexists(this);
			aoutput(out, this);
			this.finished = true;
			const { buffer, view, blockLen, isLE } = this;
			let { pos } = this;
			buffer[pos++] = 128;
			buffer.fill(0, pos);
			if (this.padOffset > blockLen - pos) {
				this.process(view, 0);
				buffer.fill(0);
			}
			setU64FromNum(view, blockLen - 8, this.length * 8, isLE);
			this.process(view, 0);
			this.roundClean();
			const oview = out === buffer ? view : createView(out);
			const len = this.outputLen;
			const outLen = len / 4;
			const state = this.get();
			if (len % 4 || outLen > state.length) throw new Error("invalid outputLen");
			for (let i = 0; i < outLen; i++) oview.setUint32(4 * i, state[i], isLE);
		}
		digest() {
			const { buffer, outputLen } = this;
			this.digestInto(buffer);
			const res = buffer.slice(0, outputLen);
			this.destroy();
			return res;
		}
		_cloneIntoMeta(to) {
			const { buffer, length, finished, destroyed, pos } = this;
			to.destroyed = destroyed;
			to.finished = finished;
			to.length = length;
			to.pos = pos;
			if (pos) to.buffer.set(buffer);
			return to;
		}
		clone() {
			return this._cloneInto();
		}
	};
	/**
	* Initial SHA-2 state: fractional parts of square roots of first 16 primes 2..53.
	* Check out `test/misc/sha2-gen-iv.js` for recomputation guide.
	*/
	/** Initial SHA256 state from RFC 6234 §6.1: the first 32 bits of the fractional parts of the
	* square roots of the first eight prime numbers. Exported as a shared table; callers must treat
	* it as read-only because constructors copy words from it by index. */
	const SHA256_IV = /* @__PURE__ */ Uint32Array.from([
		0x6a09e667,
		0xbb67ae85,
		0x3c6ef372,
		0xa54ff53a,
		0x510e527f,
		0x9b05688c,
		528734635,
		0x5be0cd19
	]);
	// node_modules/@noble/hashes/sha2.js
	/**
	* SHA2 hash function. A.k.a. sha256, sha384, sha512, sha512_224, sha512_256.
	* SHA256 is the fastest hash implementable in JS, even faster than Blake3.
	* Check out {@link https://www.rfc-editor.org/rfc/rfc4634 | RFC 4634} and
	* {@link https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.180-4.pdf | FIPS 180-4}.
	* @module
	*/
	/**
	* SHA-224 / SHA-256 round constants from RFC 6234 §5.1: the first 32 bits
	* of the cube roots of the first 64 primes (2..311).
	*/
	const SHA256_K$1 = /* @__PURE__ */ Uint32Array.from([
		0x428a2f98,
		0x71374491,
		0xb5c0fbcf,
		0xe9b5dba5,
		961987163,
		0x59f111f1,
		0x923f82a4,
		0xab1c5ed5,
		0xd807aa98,
		310598401,
		607225278,
		0x550c7dc3,
		0x72be5d74,
		0x80deb1fe,
		0x9bdc06a7,
		0xc19bf174,
		0xe49b69c1,
		0xefbe4786,
		0xfc19dc6,
		604807628,
		770255983,
		0x4a7484aa,
		0x5cb0a9dc,
		0x76f988da,
		0x983e5152,
		0xa831c66d,
		0xb00327c8,
		0xbf597fc7,
		0xc6e00bf3,
		0xd5a79147,
		0x6ca6351,
		338241895,
		666307205,
		773529912,
		0x4d2c6dfc,
		0x53380d13,
		0x650a7354,
		0x766a0abb,
		0x81c2c92e,
		0x92722c85,
		0xa2bfe8a1,
		0xa81a664b,
		0xc24b8b70,
		0xc76c51a3,
		0xd192e819,
		0xd6990624,
		0xf40e3585,
		275423344,
		430227734,
		506948616,
		659060556,
		883997877,
		958139571,
		0x4ed8aa4a,
		0x5b9cca4f,
		0x682e6ff3,
		0x748f82ee,
		0x78a5636f,
		0x84c87814,
		0x8cc70208,
		0x90befffa,
		0xa4506ceb,
		0xbef9a3f7,
		0xc67178f2
	]);
	/** Reusable SHA-224 / SHA-256 message schedule buffer `W_t` from RFC 6234 §6.2 step 1. */
	const SHA256_W = /* @__PURE__ */ new Uint32Array(64);
	/** Internal SHA-224 / SHA-256 compression engine from RFC 6234 §6.2. */
	var SHA2_32B = class extends HashMD {
		A = 0;
		B = 0;
		C = 0;
		D = 0;
		E = 0;
		F = 0;
		G = 0;
		H = 0;
		constructor(outputLen, IV) {
			super(64, outputLen, 8, false);
			this.A = IV[0] | 0;
			this.B = IV[1] | 0;
			this.C = IV[2] | 0;
			this.D = IV[3] | 0;
			this.E = IV[4] | 0;
			this.F = IV[5] | 0;
			this.G = IV[6] | 0;
			this.H = IV[7] | 0;
		}
		get() {
			const { A, B, C, D, E, F, G, H } = this;
			return [
				A,
				B,
				C,
				D,
				E,
				F,
				G,
				H
			];
		}
		set(A, B, C, D, E, F, G, H) {
			this.A = A | 0;
			this.B = B | 0;
			this.C = C | 0;
			this.D = D | 0;
			this.E = E | 0;
			this.F = F | 0;
			this.G = G | 0;
			this.H = H | 0;
		}
		_cloneInto(to) {
			(to ||= new this.constructor()).set(...this.get());
			return this._cloneIntoMeta(to);
		}
		process(view, offset) {
			for (let i = 0; i < 16; i++, offset += 4) SHA256_W[i] = view.getUint32(offset, false);
			for (let i = 16; i < 64; i++) {
				const W15 = SHA256_W[i - 15];
				const W2 = SHA256_W[i - 2];
				const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
				const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
				SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
			}
			let { A, B, C, D, E, F, G, H } = this;
			for (let i = 0; i < 64; i++) {
				const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
				const T1 = H + sigma1 + Chi(E, F, G) + SHA256_K$1[i] + SHA256_W[i] | 0;
				const T2 = (rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22)) + Maj(A, B, C) | 0;
				H = G;
				G = F;
				F = E;
				E = D + T1 | 0;
				D = C;
				C = B;
				B = A;
				A = T1 + T2 | 0;
			}
			A = A + this.A | 0;
			B = B + this.B | 0;
			C = C + this.C | 0;
			D = D + this.D | 0;
			E = E + this.E | 0;
			F = F + this.F | 0;
			G = G + this.G | 0;
			H = H + this.H | 0;
			this.set(A, B, C, D, E, F, G, H);
		}
		roundClean() {
			clean(SHA256_W);
		}
		destroy() {
			this.destroyed = true;
			this.set(0, 0, 0, 0, 0, 0, 0, 0);
			clean(this.buffer);
		}
	};
	/** Internal SHA-256 hash class grounded in RFC 6234 §6.2. */
	var _SHA256 = class extends SHA2_32B {
		constructor() {
			super(32, SHA256_IV);
		}
	};
	/**
	* SHA2-256 hash function from RFC 4634. In JS it's the fastest: even faster than Blake3. Some info:
	*
	* - Trying 2^128 hashes would get 50% chance of collision, using birthday attack.
	* - BTC network is doing 2^70 hashes/sec (2^95 hashes/year) as per 2025.
	* - Each sha256 hash is executing 2^18 bit operations.
	* - Good 2024 ASICs can do 200Th/sec with 3500 watts of power, corresponding to 2^36 hashes/joule.
	* @param msg - message bytes to hash
	* @param opts - Reserved hash options.
	* @returns Digest bytes.
	* @example
	* Hash a message with SHA2-256.
	* ```ts
	* sha256(new Uint8Array([97, 98, 99]));
	* ```
	*/
	const sha256 = /* @__PURE__ */ createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1));
	// node_modules/@noble/curves/utils.js
	/**
	* Hex, bytes and number utilities.
	* @module
	*/
	/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
	/**
	* Validates that a value is an array, optionally validating each element.
	* @param item - Value to validate.
	* @param title - Label included in thrown errors.
	* @param inner - Optional per-element validator, called with the element and its label.
	* @returns The validated array.
	* @example
	* Validate an array of points before batch processing.
	*
	* ```ts
	* aarray([1n, 2n], 'scalars');
	* ```
	*/
	function aarray(item, title, inner = () => {}) {
		if (!Array.isArray(item)) throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
		for (let i = 0; i < item.length; i++) inner(item[i], `${title}[${i}]`);
		return item;
	}
	/**
	* Validates that a value is a byte array.
	* @param value - Value to validate.
	* @param length - Optional exact byte length.
	* @param title - Optional field name.
	* @returns Original byte array.
	* @example
	* Reject non-byte input before passing data into curve code.
	*
	* ```ts
	* abytes(new Uint8Array(1));
	* ```
	*/
	const abytes = (value, length, title) => abytes$1(value, length, title);
	/**
	* Validates that a value is a non-negative safe integer.
	* @param n - Value to validate.
	* @param title - Optional field name.
	* @returns The validated number.
	* @example
	* Validate a numeric length before allocating buffers.
	*
	* ```ts
	* anumber(1);
	* ```
	*/
	const anumber = anumber$1;
	/**
	* Asserts something is a string.
	* @param value - Value to validate.
	* @param title - Label included in thrown errors.
	* @returns The validated string.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Validate a label string.
	*
	* ```ts
	* astring('example', 'label');
	* ```
	*/
	function astring(value, title = "") {
		if (typeof value !== "string") {
			const prefix = title && `"${title}" `;
			throw new TypeError(prefix + "expected string, got type=" + typeof value);
		}
		return value;
	}
	/**
	* Asserts something is a plain object-ish value, not null or array.
	* @param value - Value to validate.
	* @param title - Label included in thrown errors.
	* @returns The validated object.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Validate an options object before checking fields.
	*
	* ```ts
	* aobject({ flag: true });
	* ```
	*/
	function aobject(value, title = "object") {
		if (value === null || typeof value !== "object" || Array.isArray(value)) throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
		return value;
	}
	/**
	* Asserts something is a function.
	* @param value - Value to validate.
	* @param title - Label included in thrown errors.
	* @returns The validated function.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Validate a required method before calling it.
	*
	* ```ts
	* afunction(() => true, 'predicate');
	* ```
	*/
	function afunction(value, title) {
		if (typeof value !== "function") throw new TypeError(`"${title}" is invalid: expected function, got ${typeof value}`);
		return value;
	}
	/**
	* Encodes bytes as lowercase hex.
	* @param bytes - Bytes to encode.
	* @returns Lowercase hex string.
	* @example
	* Serialize bytes as hex for logging or fixtures.
	*
	* ```ts
	* bytesToHex(Uint8Array.of(1, 2, 3));
	* ```
	*/
	const bytesToHex = bytesToHex$1;
	/**
	* Concatenates byte arrays.
	* @param arrays - Byte arrays to join.
	* @returns Concatenated bytes.
	* @example
	* Join domain-separated chunks into one buffer.
	*
	* ```ts
	* concatBytes(Uint8Array.of(1), Uint8Array.of(2));
	* ```
	*/
	const concatBytes = (...arrays) => concatBytes$1(...arrays);
	/**
	* Decodes lowercase or uppercase hex into bytes.
	* @param hex - Hex string to decode.
	* @returns Decoded bytes.
	* @example
	* Parse fixture hex into bytes before hashing.
	*
	* ```ts
	* hexToBytes('0102');
	* ```
	*/
	const hexToBytes = (hex) => hexToBytes$1(hex);
	/**
	* Checks whether a value is a Uint8Array.
	* @param a - Value to inspect.
	* @returns `true` when `a` is a Uint8Array.
	* @example
	* Branch on byte input before decoding it.
	*
	* ```ts
	* isBytes(new Uint8Array(1));
	* ```
	*/
	const isBytes = isBytes$1;
	/**
	* Reads random bytes from the platform CSPRNG.
	* @param bytesLength - Number of random bytes to read.
	* @returns Fresh random bytes.
	* @example
	* Generate a random seed for a keypair.
	*
	* ```ts
	* randomBytes(2);
	* ```
	*/
	const randomBytes = (bytesLength) => randomBytes$1(bytesLength);
	const _0n$4 = /* @__PURE__ */ BigInt(0);
	const _1n$3 = /* @__PURE__ */ BigInt(1);
	const atitle = (title) => title ? `"${title}" ` : "";
	/**
	* Validates that a flag is boolean.
	* @param value - Value to validate.
	* @param title - Optional field name.
	* @returns Original value.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Reject non-boolean option flags early.
	*
	* ```ts
	* abool(true);
	* ```
	*/
	function abool(value, title = "") {
		if (typeof value !== "boolean") throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
		return value;
	}
	/**
	* Validates that a value is a non-negative bigint or safe integer.
	* @param n - Value to validate.
	* @returns The same validated value.
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate one integer-like value before serializing it.
	*
	* ```ts
	* abignumber(1n);
	* ```
	*/
	function abignumber(n) {
		if (typeof n === "bigint") {
			if (!isPosBig(n)) throw new RangeError("positive bigint expected, got " + n);
		} else anumber(n);
		return n;
	}
	/**
	* Validates that a value is a safe integer.
	* @param value - Integer to validate.
	* @param title - Optional field name.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate a window size before scalar arithmetic uses it.
	*
	* ```ts
	* asafenumber(1);
	* ```
	*/
	function asafenumber(value, title = "") {
		if (typeof value !== "number") {
			const prefix = title && `"${title}" `;
			throw new TypeError(prefix + "expected number, got type=" + typeof value);
		}
		if (!Number.isSafeInteger(value)) {
			const prefix = title && `"${title}" `;
			throw new RangeError(prefix + "expected safe integer, got " + value);
		}
	}
	/**
	* Encodes a bigint into even-length big-endian hex.
	* The historical "unpadded" name only means "no fixed-width field padding"; odd-length hex still
	* gets one leading zero nibble so the result always represents whole bytes.
	* @param num - Number to encode.
	* @returns Big-endian hex string.
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Encode a scalar into hex without a `0x` prefix.
	*
	* ```ts
	* numberToHexUnpadded(255n);
	* ```
	*/
	function numberToHexUnpadded(num) {
		const hex = abignumber(num).toString(16);
		return hex.length & 1 ? "0" + hex : hex;
	}
	/**
	* Parses a big-endian hex string into bigint.
	* Accepts odd-length hex through the native `BigInt('0x' + hex)` parser and currently surfaces the
	* same native `SyntaxError` for malformed hex instead of wrapping it in a library-specific error.
	* @param hex - Hex string without `0x`.
	* @returns Parsed bigint value.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Parse a scalar from fixture hex.
	*
	* ```ts
	* hexToNumber('ff');
	* ```
	*/
	function hexToNumber(hex) {
		if (typeof hex !== "string") throw new TypeError("hex string expected, got " + typeof hex);
		return hex === "" ? _0n$4 : BigInt("0x" + hex);
	}
	/**
	* Parses big-endian bytes into bigint.
	* @param bytes - Bytes in big-endian order.
	* @returns Parsed bigint value.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Read a scalar encoded in network byte order.
	*
	* ```ts
	* bytesToNumberBE(Uint8Array.of(1, 0));
	* ```
	*/
	function bytesToNumberBE(bytes) {
		return hexToNumber(bytesToHex$1(bytes));
	}
	/**
	* Parses little-endian bytes into bigint.
	* @param bytes - Bytes in little-endian order.
	* @returns Parsed bigint value.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Read a scalar encoded in little-endian form.
	*
	* ```ts
	* bytesToNumberLE(Uint8Array.of(1, 0));
	* ```
	*/
	function bytesToNumberLE(bytes) {
		return hexToNumber(bytesToHex$1(copyBytes(abytes$1(bytes)).reverse()));
	}
	/**
	* Encodes a bigint into fixed-length big-endian bytes.
	* @param n - Number to encode.
	* @param len - Output length in bytes. Must be greater than zero.
	* @returns Big-endian byte array.
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @throws If a documented runtime validation or state check fails. {@link Error}
	* @example
	* Serialize a scalar into a 32-byte field element.
	*
	* ```ts
	* numberToBytesBE(255n, 2);
	* ```
	*/
	function numberToBytesBE(n, len) {
		anumber$1(len);
		if (len === 0) throw new Error("zero output length is invalid");
		n = abignumber(n);
		const expectedLen = len * 2;
		const hex = n.toString(16);
		if (hex.length > expectedLen) throw new RangeError("number is too large");
		return hexToBytes$1(hex.padStart(expectedLen, "0"));
	}
	/**
	* Encodes a bigint into fixed-length little-endian bytes.
	* @param n - Number to encode.
	* @param len - Output length in bytes.
	* @returns Little-endian byte array.
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @throws If a documented runtime validation or state check fails. {@link Error}
	* @example
	* Serialize a scalar for little-endian protocols.
	*
	* ```ts
	* numberToBytesLE(255n, 2);
	* ```
	*/
	function numberToBytesLE(n, len) {
		return numberToBytesBE(n, len).reverse();
	}
	/**
	* Copies Uint8Array. We can't use u8a.slice(), because u8a can be Buffer,
	* and Buffer#slice creates mutable copy. Never use Buffers!
	* @param bytes - Bytes to copy.
	* @returns Detached copy.
	* @example
	* Make an isolated copy before mutating serialized bytes.
	*
	* ```ts
	* copyBytes(Uint8Array.of(1, 2, 3));
	* ```
	*/
	function copyBytes(bytes) {
		return Uint8Array.from(abytes(bytes));
	}
	/**
	* Checks whether n is non-negative bigint. Historical name.
	* @param n - candidate value
	* @returns `true` when the value is bigint and 0 or larger
	* @example
	* Check a candidate scalar before range validation.
	*
	* ```ts
	* isPosBig(2n);
	* ```
	*/
	function isPosBig(n) {
		return typeof n === "bigint" && _0n$4 <= n;
	}
	/**
	* Checks whether a bigint lies inside a half-open range.
	* @param n - Candidate value.
	* @param min - Inclusive lower bound.
	* @param max - Exclusive upper bound.
	* @returns `true` when the value is inside the range.
	* @example
	* Check whether a candidate scalar fits the field order.
	*
	* ```ts
	* inRange(2n, 1n, 3n);
	* ```
	*/
	function inRange(n, min, max) {
		return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
	}
	/**
	* Asserts `min <= n < max`. NOTE: upper bound is exclusive.
	* @param title - Value label for error messages.
	* @param n - Candidate value.
	* @param min - Inclusive lower bound.
	* @param max - Exclusive upper bound.
	* Wrong-type inputs are not separated from out-of-range values here: they still flow through the
	* shared `RangeError` path because this is only a throwing wrapper around `inRange(...)`.
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Assert that a bigint stays within one half-open range.
	*
	* ```ts
	* aInRange('x', 2n, 1n, 256n);
	* ```
	*/
	function aInRange(title, n, min, max) {
		if (!inRange(n, min, max)) throw new RangeError("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
	}
	/**
	* Calculates amount of bits in a bigint.
	* Same as `n.toString(2).length`
	* TODO: merge with nLength in modular
	* @param n - Value to inspect.
	* @returns Bit length.
	* @throws If the value is negative. {@link Error}
	* @example
	* Measure the bit length of a scalar before serialization.
	*
	* ```ts
	* bitLen(8n);
	* ```
	*/
	function bitLen(n) {
		if (n < _0n$4) throw new Error("expected non-negative bigint, got " + n);
		return n === _0n$4 ? 0 : n.toString(2).length;
	}
	/**
	* Calculate mask for N bits. Not using ** operator with bigints because of old engines.
	* Same as BigInt(`0b${Array(i).fill('1').join('')}`)
	* @param n - Number of bits. Negative widths are currently passed through to raw bigint shift
	*   semantics and therefore produce `-1n`.
	* @returns Bitmask value.
	* @example
	* Calculate mask for N bits.
	*
	* ```ts
	* bitMask(4);
	* ```
	*/
	const bitMask = (n) => {
		asafenumber(n, "n");
		return (_1n$3 << BigInt(n)) - _1n$3;
	};
	/**
	* Minimal HMAC-DRBG from NIST 800-90 for RFC6979 sigs.
	* @param hashLen - Hash output size in bytes. Callers are expected to pass a positive length; `0`
	*   is not rejected here and would make the internal generate loop non-progressing.
	* @param qByteLen - Requested output size in bytes. Callers are expected to pass a positive length.
	* @param hmacFn - HMAC implementation.
	* @returns Function that will call DRBG until the predicate returns anything
	*   other than `undefined`.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Build a deterministic nonce generator for RFC6979-style signing.
	*
	* ```ts
	* import { createHmacDrbg } from '@noble/curves/utils.js';
	* import { hmac } from '@noble/hashes/hmac.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const hmacFn = (key: Uint8Array, msg: Uint8Array) => hmac(sha256, key, msg);
	* const drbg = createHmacDrbg(32, 32, hmacFn);
	* const seed = new Uint8Array(32);
	* drbg(seed, (bytes) => bytes);
	* ```
	*/
	function createHmacDrbg(hashLen, qByteLen, hmacFn) {
		anumber$1(hashLen, "hashLen");
		anumber$1(qByteLen, "qByteLen");
		if (typeof hmacFn !== "function") throw new TypeError("hmacFn must be a function");
		const u8n = (len) => new Uint8Array(len);
		const NULL = Uint8Array.of();
		const byte0 = Uint8Array.of(0);
		const byte1 = Uint8Array.of(1);
		const _maxDrbgIters = 1e3;
		let v = u8n(hashLen);
		let k = u8n(hashLen);
		let i = 0;
		const reset = () => {
			v.fill(1);
			k.fill(0);
			i = 0;
		};
		const h = (...msgs) => hmacFn(k, concatBytes(v, ...msgs));
		const reseed = (seed = NULL) => {
			k = h(byte0, seed);
			v = h();
			if (seed.length === 0) return;
			k = h(byte1, seed);
			v = h();
		};
		const gen = () => {
			if (i++ >= _maxDrbgIters) throw new Error("drbg: tried max amount of iterations");
			let len = 0;
			const out = [];
			while (len < qByteLen) {
				v = h();
				const sl = v.slice();
				out.push(sl);
				len += v.length;
			}
			return concatBytes(...out);
		};
		const genUntil = (seed, pred) => {
			reset();
			reseed(seed);
			let res = void 0;
			while ((res = pred(gen())) === void 0) reseed();
			reset();
			return res;
		};
		return genUntil;
	}
	/**
	* Validates declared required and optional field types on a plain object.
	* Extra keys are intentionally ignored because many callers validate only the subset they use from
	* richer option bags or runtime objects.
	* This walks field schemas and formats detailed errors, so avoid it on hot paths; use direct
	* one-line guards such as `aobject()`, `afunction()`, `abool()`, or `asafenumber()` instead.
	* @param object - Object to validate.
	* @param fields - Required field types.
	* @param optFields - Optional field types.
	* @param title - Object label included in thrown errors.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Check user options before building a curve helper.
	*
	* ```ts
	* validateObject({ flag: true }, { flag: 'boolean' });
	* ```
	*/
	function validateObject(object, fields = {}, optFields = {}, title = "object") {
		aobject(object, title);
		aobject(fields, "fields");
		aobject(optFields, "optFields");
		function checkField(fieldName, expectedType, isOpt) {
			const label = title === "object" ? `param "${String(fieldName)}"` : `"${title}.${String(fieldName)}"`;
			const val = object[fieldName];
			if (!Object.hasOwn(object, fieldName) && (isOpt ? val !== void 0 : expectedType !== "function")) throw new TypeError(`${label} is invalid: expected own property`);
			if (isOpt && val === void 0) return;
			const current = typeof val;
			if (current !== expectedType || val === null) throw new TypeError(`${label} is invalid: expected ${expectedType}, got ${current}`);
		}
		const iter = (f, isOpt) => Object.entries(f).forEach(([k, v]) => checkField(k, v, isOpt));
		iter(fields, false);
		iter(optFields, true);
	}
	// node_modules/@noble/curves/abstract/modular.js
	/**
	* Utils for modular division and fields.
	* Field over 11 is a finite (Galois) field is integer number operations `mod 11`.
	* There is no division: it is replaced by modular multiplicative inverse.
	* @module
	*/
	/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
	const _0n$3 = /* @__PURE__ */ BigInt(0);
	const _1n$2 = /* @__PURE__ */ BigInt(1);
	const _2n$2 = /* @__PURE__ */ BigInt(2);
	const _3n$1 = /* @__PURE__ */ BigInt(3);
	const _4n$2 = /* @__PURE__ */ BigInt(4);
	const _5n = /* @__PURE__ */ BigInt(5);
	const _7n = /* @__PURE__ */ BigInt(7);
	const _8n = /* @__PURE__ */ BigInt(8);
	const _9n = /* @__PURE__ */ BigInt(9);
	const _15n = /* @__PURE__ */ BigInt(15);
	const _16n = /* @__PURE__ */ BigInt(16);
	const POW_WINDOWED_MIN = /* @__PURE__ */ BigInt("0x10000000000000000");
	/**
	* @param a - Dividend value.
	* @param b - Positive modulus.
	* @returns Reduced value in `[0, b)` only when `b` is positive.
	* @throws If the modulus is not positive. {@link Error}
	* @example
	* Normalize a bigint into one field residue.
	*
	* ```ts
	* mod(-1n, 5n);
	* ```
	*/
	function mod(a, b) {
		if (b <= _0n$3) throw new Error("mod: expected positive modulus, got " + b);
		const result = a % b;
		return result >= _0n$3 ? result : b + result;
	}
	/**
	* Efficiently raise num to a power with modular reduction.
	* Unsafe in some contexts: uses ladder, so can expose bigint bits.
	* Low-level helper: callers that need canonical residues must pass a valid `num` for the chosen
	* modulus instead of relying on the `power===0/1` fast paths to normalize it.
	* @param num - Base value.
	* @param power - Exponent value.
	* @param modulo - Reduction modulus.
	* @returns Modular exponentiation result.
	* @throws If the modulus or exponent is invalid. {@link Error}
	* @example
	* Raise one bigint to a modular power.
	*
	* ```ts
	* pow(2n, 6n, 11n) // 64n % 11n == 9n
	* ```
	*/
	function pow(num, power, modulo) {
		if (modulo <= _1n$2) throw new Error("pow: expected modulus > 1, got " + modulo);
		if (typeof power !== "bigint") throw new TypeError("invalid exponent: expected bigint, got " + typeof power);
		if (power < _0n$3) throw new Error("invalid exponent, negatives unsupported");
		if (power === _0n$3) return _1n$2;
		if (power === _1n$2) return num;
		let d = num % modulo;
		if (d < _0n$3) d += modulo;
		if (power < POW_WINDOWED_MIN) {
			let p = _1n$2;
			while (power > _0n$3) {
				if (power & _1n$2) p = p * d % modulo;
				d = d * d % modulo;
				power >>= _1n$2;
			}
			return p;
		}
		const digits = [];
		while (power > _0n$3) {
			digits.push(Number(power & _15n));
			power >>= _4n$2;
		}
		const table = new Array(16);
		table[0] = _1n$2;
		table[1] = d;
		for (let i = 2; i < 16; i++) table[i] = table[i - 1] * d % modulo;
		let p = table[digits[digits.length - 1]];
		for (let w = digits.length - 2; w >= 0; w--) {
			p = p * p % modulo;
			p = p * p % modulo;
			p = p * p % modulo;
			p = p * p % modulo;
			const digit = digits[w];
			if (digit !== 0) p = p * table[digit] % modulo;
		}
		return p;
	}
	/**
	* Does `x^(2^power)` mod p. `pow2(30, 4)` == `30^(2^4)`.
	* Low-level helper: callers that need canonical residues must pass a valid `x` for the chosen
	* modulus; the `power===0` fast path intentionally returns the input unchanged.
	* @param x - Base value.
	* @param power - Number of squarings.
	* @param modulo - Reduction modulus.
	* @returns Repeated-squaring result.
	* @throws If the exponent is negative. {@link Error}
	* @example
	* Apply repeated squaring inside one field.
	*
	* ```ts
	* pow2(3n, 2n, 11n);
	* ```
	*/
	function pow2(x, power, modulo) {
		if (modulo <= _1n$2) throw new Error("pow2: expected modulus > 1, got " + modulo);
		if (power < _0n$3) throw new Error("pow2: expected non-negative exponent, got " + power);
		let res = x;
		while (power-- > _0n$3) {
			res *= res;
			res %= modulo;
		}
		return res;
	}
	/**
	* Inverses number over modulo.
	* Implemented using the {@link https://brilliant.org/wiki/extended-euclidean-algorithm/ | extended Euclidean algorithm}.
	* @param number - Value to invert.
	* @param modulo - Modulus greater than 1.
	* @returns Multiplicative inverse.
	* @throws If the modulus is invalid or the inverse does not exist. {@link Error}
	* @example
	* Compute one modular inverse with the extended Euclidean algorithm.
	*
	* ```ts
	* invert(3n, 11n);
	* ```
	*/
	function invert(number, modulo) {
		if (number === _0n$3) throw new Error("invert: expected non-zero number");
		if (modulo <= _1n$2) throw new Error("invert: expected modulus > 1, got " + modulo);
		let a = mod(number, modulo);
		let b = modulo;
		let x = _0n$3, u = _1n$2;
		while (a !== _0n$3) {
			const q = b / a;
			const r = b - a * q;
			const m = x - u * q;
			b = a, a = r, x = u, u = m;
		}
		if (b !== _1n$2) throw new Error("invert: does not exist");
		return mod(x, modulo);
	}
	/**
	* Inverses number over modulo using Fermat's little theorem: `a^(p-2) ≡ a⁻¹ (mod p)`.
	*
	* Unlike {@link invert} (extended Euclidean), the exponent `p-2` is a public constant, so the
	* underlying square-and-multiply has the same control flow for every secret `a`: there is no
	* data-dependent branching or loop count that could leak `a` through timing (e.g. Minerva-style
	* ECDSA nonce-inversion attacks). This is only "algorithmically" constant-time — JS bigint
	* multiplication/reduction is still value-dependent — and it is roughly 4x slower than
	* {@link invert}.
	*
	* REQUIRES a prime modulus; Fermat's theorem does not hold otherwise. The result is verified to be
	* a real inverse, so a non-prime modulus (or a non-invertible input) fails closed with an error
	* instead of returning a wrong value.
	* @param a - Value to invert.
	* @param prime - Prime modulus.
	* @returns Multiplicative inverse in `[1, prime)`.
	* @throws If the modulus is below 2, the input reduces to zero, or the inverse does not exist.
	*   {@link Error}
	* @example
	* Compute one modular inverse without secret-dependent branching.
	*
	* ```ts
	* invertCt(3n, 11n); // 4n, since 3 * 4 = 12 ≡ 1 (mod 11)
	* ```
	*/
	function invertCt(a, prime) {
		if (prime <= _1n$2) throw new Error("invertCt: expected prime modulus > 1, got " + prime);
		const an = mod(a, prime);
		if (an === _0n$3) throw new Error("invertCt: expected non-zero number");
		const inverse = pow(an, prime - _2n$2, prime);
		if (mod(an * inverse, prime) !== _1n$2) throw new Error("invertCt: does not exist");
		return inverse;
	}
	function assertIsSquare(Fp, root, n) {
		const F = Fp;
		if (!F.eql(F.sqr(root), n)) throw new Error("Cannot find square root");
	}
	function aoddModulus(order, fnName) {
		if ((order & _1n$2) === _0n$3) throw new Error(fnName + ": expected odd modulus, got " + order);
	}
	function sqrt3mod4(Fp, n) {
		const F = Fp;
		const p1div4 = (F.ORDER + _1n$2) / _4n$2;
		const root = F.pow(n, p1div4);
		assertIsSquare(F, root, n);
		return root;
	}
	function sqrt5mod8(Fp, n) {
		const F = Fp;
		const p5div8 = (F.ORDER - _5n) / _8n;
		const n2 = F.mul(n, _2n$2);
		const v = F.pow(n2, p5div8);
		const nv = F.mul(n, v);
		const i = F.mul(F.mul(nv, _2n$2), v);
		const root = F.mul(nv, F.sub(i, F.ONE));
		assertIsSquare(F, root, n);
		return root;
	}
	function sqrt9mod16(P) {
		const Fp_ = Field(P);
		const tn = tonelliShanks(P);
		const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
		const c2 = tn(Fp_, c1);
		const c3 = tn(Fp_, Fp_.neg(c1));
		const c4 = (P + _7n) / _16n;
		return ((Fp, n) => {
			const F = Fp;
			let tv1 = F.pow(n, c4);
			let tv2 = F.mul(tv1, c1);
			const tv3 = F.mul(tv1, c2);
			const tv4 = F.mul(tv1, c3);
			const e1 = F.eql(F.sqr(tv2), n);
			const e2 = F.eql(F.sqr(tv3), n);
			tv1 = F.cmov(tv1, tv2, e1);
			tv2 = F.cmov(tv4, tv3, e2);
			const e3 = F.eql(F.sqr(tv2), n);
			const root = F.cmov(tv1, tv2, e3);
			assertIsSquare(F, root, n);
			return root;
		});
	}
	/**
	* Tonelli-Shanks square root search algorithm.
	* This implementation is variable-time: it searches data-dependently for the first non-residue `Z`
	* and for the smallest `i` in the main loop, unlike RFC 9380 Appendix I.4's constant-time shape.
	* 1. {@link https://eprint.iacr.org/2012/685.pdf | eprint 2012/685}, page 12
	* 2. Square Roots from 1; 24, 51, 10 to Dan Shanks
	* @param P - field order
	* @returns function that takes field Fp (created from P) and number n
	* @throws If the field is too small, non-prime, or the square root does not exist. {@link Error}
	* @example
	* Construct a square-root helper for primes that need Tonelli-Shanks.
	*
	* ```ts
	* import { Field, tonelliShanks } from '@noble/curves/abstract/modular.js';
	* const Fp = Field(17n);
	* const sqrt = tonelliShanks(17n)(Fp, 4n);
	* ```
	*/
	function tonelliShanks(P) {
		if (P < _3n$1) throw new Error("sqrt is not defined for small field");
		aoddModulus(P, "tonelliShanks");
		let Q = P - _1n$2;
		let S = 0;
		while (Q % _2n$2 === _0n$3) {
			Q /= _2n$2;
			S++;
		}
		let Z = _2n$2;
		const _Fp = Field(P);
		while (FpLegendre(_Fp, Z) === 1) if (Z++ > 1e3) throw new Error("Cannot find square root: probably non-prime P");
		if (S === 1) return sqrt3mod4;
		let cc = _Fp.pow(Z, Q);
		const Q1div2 = (Q + _1n$2) / _2n$2;
		return function tonelliSlow(Fp, n) {
			const F = Fp;
			if (F.is0(n)) return n;
			if (FpLegendre(F, n) !== 1) throw new Error("Cannot find square root");
			let M = S;
			let c = F.mul(F.ONE, cc);
			let t = F.pow(n, Q);
			let R = F.pow(n, Q1div2);
			while (!F.eql(t, F.ONE)) {
				if (F.is0(t)) throw new Error("Cannot find square root: probably non-prime P");
				let i = 1;
				let t_tmp = F.sqr(t);
				while (!F.eql(t_tmp, F.ONE)) {
					i++;
					t_tmp = F.sqr(t_tmp);
					if (i === M) throw new Error("Cannot find square root");
				}
				const exponent = _1n$2 << BigInt(M - i - 1);
				const b = F.pow(c, exponent);
				M = i;
				c = F.sqr(b);
				t = F.mul(t, c);
				R = F.mul(R, b);
			}
			return R;
		};
	}
	/**
	* Square root for a finite field. Will try optimized versions first:
	*
	* 1. P ≡ 3 (mod 4)
	* 2. P ≡ 5 (mod 8)
	* 3. P ≡ 9 (mod 16)
	* 4. Tonelli-Shanks algorithm
	*
	* Different algorithms can give different roots, it is up to user to decide which one they want.
	* For example there is FpSqrtOdd/FpSqrtEven to choose a root by oddness
	* (used for hash-to-curve).
	* @param P - Field order.
	* @returns Square-root helper. The generic fallback inherits Tonelli-Shanks' variable-time
	*   behavior and this selector assumes prime-field-style integer moduli.
	* @throws If the field is unsupported or the square root does not exist. {@link Error}
	* @example
	* Choose the square-root helper appropriate for one field modulus.
	*
	* ```ts
	* import { Field, FpSqrt } from '@noble/curves/abstract/modular.js';
	* const Fp = Field(17n);
	* const sqrt = FpSqrt(17n)(Fp, 4n);
	* ```
	*/
	function FpSqrt(P) {
		aoddModulus(P, "Fp.sqrt");
		if (P % _4n$2 === _3n$1) return sqrt3mod4;
		if (P % _8n === _5n) return sqrt5mod8;
		if (P % _16n === _9n) return sqrt9mod16(P);
		return tonelliShanks(P);
	}
	const FIELD_FIELDS = [
		"create",
		"isValid",
		"is0",
		"neg",
		"inv",
		"sqrt",
		"sqr",
		"eql",
		"add",
		"sub",
		"mul",
		"pow",
		"div",
		"addN",
		"subN",
		"mulN",
		"sqrN"
	];
	/**
	* @param field - Field implementation.
	* @returns Validated field. This only checks the arithmetic subset needed by generic helpers; it
	*   does not guarantee full runtime-method coverage for serialization, batching, `cmov`, or
	*   field-specific extras beyond positive `BYTES` / `BITS`.
	* @throws If the field shape or numeric metadata are invalid. {@link Error}
	* @example
	* Check that a field implementation exposes the operations curve code expects.
	*
	* ```ts
	* import { Field, validateField } from '@noble/curves/abstract/modular.js';
	* const Fp = validateField(Field(17n));
	* ```
	*/
	function validateField(field) {
		aobject(field, "field");
		if (typeof field.ORDER !== "bigint") throw new TypeError("param \"ORDER\" is invalid: expected bigint, got " + typeof field.ORDER);
		asafenumber(field.BYTES, "BYTES");
		asafenumber(field.BITS, "BITS");
		for (const name of FIELD_FIELDS) afunction(field[name], "field." + name);
		if (field.BYTES < 1 || field.BITS < 1) throw new Error("invalid field: expected BYTES/BITS > 0");
		if (field.ORDER <= _1n$2) throw new Error("invalid field: expected ORDER > 1, got " + field.ORDER);
		return field;
	}
	function FpInvertBatch(Fp, nums, passZero = false) {
		validateField(Fp);
		aarray(nums, "nums");
		abool(passZero, "passZero");
		const F = Fp;
		const inverted = new Array(nums.length).fill(passZero ? F.ZERO : void 0);
		const multipliedAcc = nums.reduce((acc, num, i) => {
			if (F.is0(num)) return acc;
			inverted[i] = acc;
			return F.mul(acc, num);
		}, F.ONE);
		const invertedAcc = F.inv(multipliedAcc);
		nums.reduceRight((acc, num, i) => {
			if (F.is0(num)) return acc;
			inverted[i] = F.mul(acc, inverted[i]);
			return F.mul(acc, num);
		}, invertedAcc);
		return inverted;
	}
	/**
	* Legendre symbol.
	* Legendre constant is used to calculate Legendre symbol (a | p)
	* which denotes the value of a^((p-1)/2) (mod p).
	*
	* * (a | p) ≡ 1    if a is a square (mod p), quadratic residue
	* * (a | p) ≡ -1   if a is not a square (mod p), quadratic non residue
	* * (a | p) ≡ 0    if a ≡ 0 (mod p)
	* @param Fp - Field implementation.
	* @param n - Value to inspect.
	* @returns Legendre symbol.
	* @throws If the powered value does not match a valid Legendre symbol. {@link Error}
	* @example
	* Compute the Legendre symbol of one field element.
	*
	* ```ts
	* import { Field, FpLegendre } from '@noble/curves/abstract/modular.js';
	* const Fp = Field(17n);
	* const symbol = FpLegendre(Fp, 4n);
	* ```
	*/
	function FpLegendre(Fp, n) {
		validateField(Fp);
		const F = Fp;
		aoddModulus(F.ORDER, "FpLegendre");
		const p1mod2 = (F.ORDER - _1n$2) / _2n$2;
		const powered = F.pow(n, p1mod2);
		const yes = F.eql(powered, F.ONE);
		const zero = F.eql(powered, F.ZERO);
		const no = F.eql(powered, F.neg(F.ONE));
		if (!yes && !zero && !no) throw new Error("invalid Legendre symbol result");
		return yes ? 1 : zero ? 0 : -1;
	}
	/**
	* @param n - Curve order. Callers are expected to pass a positive order.
	* @param nBitLength - Optional cached bit length. Callers are expected to pass a positive cached
	*   value when overriding the derived bit length.
	* @returns Byte and bit lengths.
	* @throws If the order or cached bit length is invalid. {@link Error}
	* @example
	* Measure the encoding sizes needed for one modulus.
	*
	* ```ts
	* nLength(255n);
	* ```
	*/
	function nLength(n, nBitLength) {
		if (nBitLength !== void 0) anumber(nBitLength);
		if (n <= _0n$3) throw new Error("invalid n length: expected positive n, got " + n);
		if (nBitLength !== void 0 && nBitLength < 1) throw new Error("invalid n length: expected positive bit length, got " + nBitLength);
		const bits = bitLen(n);
		if (nBitLength !== void 0 && nBitLength < bits) throw new Error(`invalid n length: expected nBitLength (${nBitLength}) >= bitLen(n) (${bits})`);
		const _nBitLength = nBitLength !== void 0 ? nBitLength : bits;
		return {
			nBitLength: _nBitLength,
			nByteLength: Math.ceil(_nBitLength / 8)
		};
	}
	const FIELD_SQRT = /* @__PURE__ */ new WeakMap();
	var _Field = class {
		ORDER;
		BITS;
		BYTES;
		isLE;
		ZERO = _0n$3;
		ONE = _1n$2;
		_lengths;
		_mod;
		constructor(ORDER, opts = {}) {
			if (ORDER <= _1n$2) throw new Error("invalid field: expected ORDER > 1, got " + ORDER);
			let _nbitLength = void 0;
			this.isLE = false;
			if (opts != null && typeof opts === "object") {
				if (typeof opts.BITS === "number") _nbitLength = opts.BITS;
				if (typeof opts.sqrt === "function") Object.defineProperty(this, "sqrt", {
					value: opts.sqrt,
					enumerable: true
				});
				if (typeof opts.isLE === "boolean") this.isLE = opts.isLE;
				if (opts.allowedLengths) this._lengths = Object.freeze(opts.allowedLengths.slice());
				if (typeof opts.modFromBytes === "boolean") this._mod = opts.modFromBytes;
			}
			const { nBitLength, nByteLength } = nLength(ORDER, _nbitLength);
			if (nByteLength > 2048) throw new Error("invalid field: expected ORDER of <= 2048 bytes");
			this.ORDER = ORDER;
			this.BITS = nBitLength;
			this.BYTES = nByteLength;
			Object.freeze(this);
		}
		create(num) {
			return mod(num, this.ORDER);
		}
		isValid(num) {
			if (typeof num !== "bigint") throw new TypeError("invalid field element: expected bigint, got " + typeof num);
			return _0n$3 <= num && num < this.ORDER;
		}
		is0(num) {
			return num === _0n$3;
		}
		isValidNot0(num) {
			return !this.is0(num) && this.isValid(num);
		}
		isOdd(num) {
			return (num & _1n$2) === _1n$2;
		}
		neg(num) {
			return mod(-num, this.ORDER);
		}
		eql(lhs, rhs) {
			return lhs === rhs;
		}
		sqr(num) {
			return mod(num * num, this.ORDER);
		}
		add(lhs, rhs) {
			return mod(lhs + rhs, this.ORDER);
		}
		sub(lhs, rhs) {
			return mod(lhs - rhs, this.ORDER);
		}
		mul(lhs, rhs) {
			return mod(lhs * rhs, this.ORDER);
		}
		pow(num, power) {
			return pow(num, power, this.ORDER);
		}
		div(lhs, rhs) {
			return mod(lhs * invert(rhs, this.ORDER), this.ORDER);
		}
		sqrN(num) {
			return num * num;
		}
		addN(lhs, rhs) {
			return lhs + rhs;
		}
		subN(lhs, rhs) {
			return lhs - rhs;
		}
		mulN(lhs, rhs) {
			return lhs * rhs;
		}
		inv(num) {
			return invert(num, this.ORDER);
		}
		sqrt(num) {
			let sqrt = FIELD_SQRT.get(this);
			if (!sqrt) FIELD_SQRT.set(this, sqrt = FpSqrt(this.ORDER));
			return sqrt(this, num);
		}
		toBytes(num) {
			return this.isLE ? numberToBytesLE(num, this.BYTES) : numberToBytesBE(num, this.BYTES);
		}
		fromBytes(bytes, skipValidation = false) {
			abytes(bytes);
			const { _lengths: allowedLengths, BYTES, isLE, ORDER, _mod: modFromBytes } = this;
			if (allowedLengths) {
				if (bytes.length < 1 || !allowedLengths.includes(bytes.length) || bytes.length > BYTES) throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes.length);
				const padded = new Uint8Array(BYTES);
				padded.set(bytes, isLE ? 0 : padded.length - bytes.length);
				bytes = padded;
			}
			if (bytes.length !== BYTES) throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes.length);
			let scalar = isLE ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes);
			if (modFromBytes) scalar = mod(scalar, ORDER);
			if (!skipValidation) {
				if (!this.isValid(scalar)) throw new Error("invalid field element: outside of range 0..ORDER");
			}
			return scalar;
		}
		invertBatch(lst) {
			return FpInvertBatch(this, lst, true);
		}
		cmov(a, b, condition) {
			abool(condition, "condition");
			return condition ? b : a;
		}
	};
	/**
	* Creates a finite field. Major performance optimizations:
	* * 1. Denormalized operations like mulN instead of mul.
	* * 2. Identical object shape: never add or remove keys.
	* * 3. Frozen stable object shape; the lazy sqrt cache lives in a module-level `WeakMap`.
	* Fragile: always run a benchmark on a change.
	* Security note: operations and low-level serializers like `toBytes` don't check `isValid` for
	* all elements for performance and protocol-flexibility reasons; callers are responsible for
	* supplying valid elements when they need canonical field behavior.
	* This is low-level code, please make sure you know what you're doing.
	*
	* Note about field properties:
	* * CHARACTERISTIC p = prime number, number of elements in main subgroup.
	* * ORDER q = similar to cofactor in curves, may be composite `q = p^m`.
	*
	* @param ORDER - field order, probably prime, or could be composite
	* @param opts - Field options such as bit length or endianness. See {@link FieldOpts}.
	* @returns Frozen field instance with a stable object shape. This wrapper forwards `opts` straight
	*   into `_Field`, so it inherits `_Field`'s assumptions about cached sizes and `allowedLengths`.
	* @example
	* Construct one prime field with optional overrides.
	*
	* ```ts
	* Field(11n);
	* ```
	*/
	function Field(ORDER, opts = {}) {
		Object.freeze(_Field.prototype);
		return new _Field(ORDER, opts);
	}
	/**
	* Returns total number of bytes consumed by the field element.
	* For example, 32 bytes for usual 256-bit weierstrass curve.
	* @param fieldOrder - number of field elements, usually CURVE.n. Callers are expected to pass an
	*   order greater than 1.
	* @returns byte length of field
	* @throws If the field order is not a bigint. {@link Error}
	* @example
	* Read the fixed-width byte length of one field.
	*
	* ```ts
	* getFieldBytesLength(255n);
	* ```
	*/
	function getFieldBytesLength(fieldOrder) {
		if (typeof fieldOrder !== "bigint") throw new Error("field order must be bigint");
		if (fieldOrder <= _1n$2) throw new Error("field order must be greater than 1");
		const bitLength = bitLen(fieldOrder - _1n$2);
		return Math.ceil(bitLength / 8);
	}
	/**
	* Returns minimal amount of bytes that can be safely reduced
	* by field order.
	* Should be 2^-128 for 128-bit curve such as P256.
	* This is the reduction / modulo-bias lower bound; higher-level helpers may still impose a larger
	* absolute floor for policy reasons.
	* @param fieldOrder - number of field elements greater than 1, usually CURVE.n.
	* @returns byte length of target hash
	* @throws If the field order is invalid. {@link Error}
	* @example
	* Compute the minimum hash length needed for field reduction.
	*
	* ```ts
	* getMinHashLength(255n);
	* ```
	*/
	function getMinHashLength(fieldOrder) {
		const length = getFieldBytesLength(fieldOrder);
		return length + Math.ceil(length / 2);
	}
	/**
	* "Constant-time" private key generation utility.
	* Can take (n + n/2) or more bytes of uniform input e.g. from CSPRNG or KDF
	* and convert them into private scalar, with the modulo bias being negligible.
	* Needs at least 48 bytes of input for 32-byte private key. The implementation also keeps a hard
	* 16-byte minimum even when `getMinHashLength(...)` is smaller, so toy-small inputs do not look
	* accidentally acceptable for real scalar derivation.
	* See {@link https://research.kudelskisecurity.com/2020/07/28/the-definitive-guide-to-modulo-bias-and-how-to-avoid-it/ | Kudelski's modulo-bias guide},
	* {@link https://csrc.nist.gov/publications/detail/fips/186/5/final | FIPS 186-5 appendix A.2}, and
	* {@link https://www.rfc-editor.org/rfc/rfc9380#section-5 | RFC 9380 section 5}. Unlike RFC 9380
	* `hash_to_field`, this helper intentionally maps into the non-zero private-scalar range `1..n-1`.
	* @param key - Uniform input bytes.
	* @param fieldOrder - Size of subgroup.
	* @param isLE - interpret hash bytes as LE num
	* @returns valid private scalar
	* @throws If the hash length or field order is invalid for scalar reduction. {@link Error}
	* @example
	* Map hash output into a private scalar range.
	*
	* ```ts
	* mapHashToField(new Uint8Array(48).fill(1), 255n);
	* ```
	*/
	function mapHashToField(key, fieldOrder, isLE = false) {
		abytes(key);
		const len = key.length;
		const fieldLen = getFieldBytesLength(fieldOrder);
		const minLen = Math.max(getMinHashLength(fieldOrder), 16);
		if (len < minLen || len > 1024) throw new Error("expected " + minLen + "-1024 bytes of input, got " + len);
		const reduced = mod(isLE ? bytesToNumberLE(key) : bytesToNumberBE(key), fieldOrder - _1n$2) + _1n$2;
		return isLE ? numberToBytesLE(reduced, fieldLen) : numberToBytesBE(reduced, fieldLen);
	}
	// node_modules/@noble/curves/abstract/curve.js
	/**
	* Methods for elliptic curve multiplication by scalars.
	* Contains wNAF-based ScalarMultiplier, pippenger.
	* @module
	*/
	/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
	const _0n$2 = /* @__PURE__ */ BigInt(0);
	const _1n$1 = /* @__PURE__ */ BigInt(1);
	const _4n$1 = /* @__PURE__ */ BigInt(4);
	const BLIND_BYTES = 16;
	const BLIND_BITS = 128;
	const FW_WINDOW = 5;
	const TABLE_BYTES_MAX = /* @__PURE__ */ (() => 2 ** 31)();
	/**
	* Validates the static surface of a point constructor.
	* This is only a cheap sanity check for the constructor hooks and fields consumed by generic
	* factories; it does not certify `BASE`/`ZERO` semantics or prove the curve implementation itself.
	* @param Point - Runtime point constructor.
	* @throws On missing constructor hooks or malformed field metadata. {@link TypeError}
	* @example
	* Check that one point constructor exposes the static hooks generic helpers need.
	*
	* ```ts
	* import { ed25519 } from '@noble/curves/ed25519.js';
	* import { validatePointCons } from '@noble/curves/abstract/curve.js';
	* validatePointCons(ed25519.Point);
	* ```
	*/
	function validatePointCons(Point) {
		const pc = Point;
		if (typeof pc !== "function") throw new TypeError("\"Point\" expected constructor, got type=" + typeof Point);
		afunction(pc.fromAffine, "Point.fromAffine");
		afunction(pc.fromBytes, "Point.fromBytes");
		afunction(pc.fromHex, "Point.fromHex");
		aobject(pc.BASE, "Point.BASE");
		aobject(pc.ZERO, "Point.ZERO");
		validateField(pc.Fp);
		validateField(pc.Fn);
	}
	/**
	* Takes a bunch of Projective Points but executes only one
	* inversion on all of them. Inversion is very slow operation,
	* so this improves performance massively.
	* Optimization: converts a list of projective points to a list of identical points with Z=1.
	* Input points are left unchanged; the normalized points are returned as fresh instances.
	* @param c - Point constructor.
	* @param points - Projective points.
	* @returns Fresh projective points reconstructed from normalized affine coordinates.
	* @example
	* Batch-normalize projective points with a single shared inversion.
	*
	* ```ts
	* import { normalizeZ } from '@noble/curves/abstract/curve.js';
	* import { p256 } from '@noble/curves/nist.js';
	* const points = normalizeZ(p256.Point, [p256.Point.BASE, p256.Point.BASE.double()]);
	* ```
	*/
	function normalizeZ(c, points) {
		validatePointCons(c);
		validateMSMPoints(points, c);
		const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
		return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
	}
	function validateW(W, bits, min = 1) {
		if (!Number.isSafeInteger(W) || W < min || W > bits) throw new Error("invalid window size, expected [" + min + ".." + bits + "], got W=" + W);
	}
	function validateTableBytes(numPoints, fpBytes) {
		const bytes = numPoints * (4 * fpBytes + 128);
		if (bytes > TABLE_BYTES_MAX) throw new Error("invalid window size: table would need ~" + Math.ceil(bytes / 2 ** 20) + " MiB, max " + TABLE_BYTES_MAX / 2 ** 20 + " MiB");
	}
	/**
	* Probes an RNG once, at construction time: returns `undefined` when it is unavailable —
	* throws or returns malformed bytes — so callers can downgrade to their unblinded /
	* deterministic constant-time fallback. Blinding is defense-in-depth (DPA/template
	* hardening), not a correctness or key-secrecy requirement, so availability-based
	* downgrade is acceptable.
	*
	* The downgrade decision is deliberately static. After a successful probe the RNG becomes
	* part of the trusted contract: later misbehavior must fail closed in per-call validation
	* (throw), never downgrade — a dynamic fallback would let a tampered RNG silently strip
	* blinding on demand. A probe can only ever classify broken environments, not adversarial
	* RNGs: a stateful RNG can always behave while probed and misbehave later.
	* @param randomBytes - RNG to probe, or `undefined` when the environment provides none.
	* @param length - Byte length requested from the probe call.
	* @returns The RNG when the probe produced `length` valid bytes; `undefined` otherwise.
	* @example
	* Probe an RNG once before enabling scalar blinding.
	*
	* ```ts
	* import { probeRandomBytes } from '@noble/curves/abstract/curve.js';
	* import { randomBytes } from '@noble/hashes/utils.js';
	* const rng = probeRandomBytes(randomBytes, 16);
	* ```
	*/
	function probeRandomBytes(randomBytes, length) {
		if (randomBytes === void 0) return void 0;
		afunction(randomBytes, "randomBytes");
		try {
			const probe = randomBytes(length);
			if (!isBytes(probe) || probe.length !== length) return void 0;
		} catch {
			return;
		}
		return randomBytes;
	}
	function validateMSMPoints(points, c) {
		aarray(points, "points");
		points.forEach((p, i) => {
			if (!(p instanceof c)) throw new Error("invalid point at index " + i);
		});
	}
	function validateMSMScalars(scalars, field, maxScalar) {
		if (!Array.isArray(scalars)) throw new Error("array of scalars expected");
		scalars.forEach((s, i) => {
			if (!(maxScalar === void 0 ? field.isValid(s) : isPosBig(s) && s < maxScalar)) throw new Error("invalid scalar at index " + i);
		});
	}
	const pointWindowSizes = /* @__PURE__ */ new WeakMap();
	function getWindowSize(P) {
		return pointWindowSizes.get(P) || 1;
	}
	/** Table of odd multiples [1P, 3P, ..., (2⋅size−1)P]; width-W wNAF uses size = 2^(W−2). */
	function oddMultiples(p, size) {
		const dbl = p.double();
		const t = [p];
		for (let j = 1; j < size; j++) t.push(t[j - 1].add(dbl));
		return t;
	}
	/**
	* Width-W wNAF signed-digit recoding (W >= 2), LSB-first: digits are 0 or odd with
	* |digit| < 2^(W−1); nonzero density ~1/(W+1) (a nonzero digit is followed by W−1 zeros).
	*/
	function wnafDigits(n, W) {
		const size = 2 ** W;
		const half = size / 2;
		const mask = BigInt(size - 1);
		const d = [];
		while (n > _0n$2) {
			let w = 0;
			if (n & _1n$1) {
				w = Number(n & mask);
				if (w >= half) w -= size;
				n -= BigInt(w);
			}
			d.push(w);
			n >>= _1n$1;
		}
		return d;
	}
	/**
	* Fixed-position signed-window recoding for precomputed wNAF: `n = Σ digits[w]⋅2^(w⋅W)` with
	* digits in `[−2^(W−1)+1, 2^(W−1)]`. Digit count is fixed by `windows` (callers reserve one
	* extra window for the final carry), so recoding length does not depend on the scalar.
	*/
	function signedWindowDigits(n, W, windows) {
		const size = 2 ** W;
		const half = size / 2;
		const mask = BigInt(size - 1);
		const shiftBy = BigInt(W);
		const d = [];
		for (let w = 0; w < windows; w++) {
			let v = Number(n & mask);
			n >>= shiftBy;
			if (v > half) {
				v -= size;
				n += _1n$1;
			}
			d.push(v);
		}
		if (n !== _0n$2) throw new Error("invalid wnaf");
		return d;
	}
	/**
	* Shared vartime walk over per-scalar wNAF digit streams: one doubling of a single shared
	* accumulator per bit position of the longest recoding, one signed table addition per
	* nonzero digit. `tables[i]` must hold the odd multiples of the i-th point.
	*/
	function wnafWalk(zero, tables, digits) {
		let max = 0;
		for (const d of digits) max = Math.max(max, d.length);
		let acc = zero;
		for (let bit = max - 1; bit >= 0; bit--) {
			if (bit !== max - 1) acc = acc.double();
			for (let i = 0; i < digits.length; i++) {
				const w = digits[i][bit];
				if (w) {
					const item = tables[i][Math.abs(w) - 1 >> 1];
					acc = acc.add(w < 0 ? item.negate() : item);
				}
			}
		}
		return acc;
	}
	/**
	* Elliptic curve multiplication of Point by scalar.
	* Routes between cached-table, fixed-window, and one-shot wNAF paths; entry points validate
	* their own scalars (`mulCT`/`mulCTBlinded`: `1 <= s < Fn.ORDER`; `mulUnsafe`: up to the
	* `Fn.ORDER^4` DoS cap via {@link mulAddUnsafe}).
	* Table generation is expensive and happens on first call of `multiply()`
	* (or eagerly via `precompute(W, false)`). By default, `BASE` point is precomputed.
	*
	* Cached algorithm is signed fixed-window wNAF:
	* - table stores, for every window w, the multiples `[1..2^(W−1)]⋅2^(w⋅W)⋅P` — all doublings
	*   are baked in, so a multiplication is exactly one table addition per window
	* - window count is fixed (`ceil(bits/W) + 1`), so the point-operation count is scalar-independent
	*   (basis of the constant-time path)
	* - for a 256-bit curve and W=6: 44⋅32 = 1408 table points, 44 additions per multiply
	* - secret scalars are additionally blinded (see {@link ScalarMultiplier.mulCTBlinded}), which
	*   widens tables by 128 bits
	* @param Point - Point constructor.
	* @param randomBytes - RNG used for scalar blinding; required by the blinded secret path.
	* @example
	* Elliptic curve multiplication of Point by scalar.
	*
	* ```ts
	* import { ScalarMultiplier } from '@noble/curves/abstract/curve.js';
	* import { p256 } from '@noble/curves/nist.js';
	* const mul = new ScalarMultiplier(p256.Point);
	* ```
	*/
	var ScalarMultiplier = class {
		Point;
		BASE;
		ZERO;
		randomBytes;
		wnafPrecomputes = /* @__PURE__ */ new WeakMap();
		baseCanBeBlinded;
		bits;
		constructor(Point, randomBytes) {
			validatePointCons(Point);
			this.randomBytes = probeRandomBytes(randomBytes, BLIND_BYTES);
			this.Point = Point;
			this.BASE = Point.BASE;
			this.ZERO = Point.ZERO;
			this.bits = Point.Fn.BITS;
		}
		/**
		* Creates a signed fixed-window wNAF precomputation table: for every window w, the
		* multiples `[1..2^(W−1)]⋅2^(w⋅W)⋅P`, flattened. All doublings are baked into the table,
		* so cached multiplication is additions-only. `windows = ceil(bits/W) + 1`: the extra
		* window absorbs the final carry of signed-digit recoding.
		* For a 256-bit curve and W=6, the table is 44⋅32 = 1408 points.
		* @param point - Point instance
		* @param W - window size
		* @param bits - scalar bitlength the table must cover
		*/
		buildWnafTable(point, W, bits) {
			const windows = Math.ceil(bits / W) + 1;
			const half = 2 ** (W - 1);
			const comp = [];
			let base = point;
			for (let w = 0; w < windows; w++) {
				let acc = base;
				for (let i = 0; i < half; i++) {
					comp.push(acc);
					acc = acc.add(base);
				}
				base = comp[comp.length - 1].double();
			}
			return {
				W,
				bits,
				windows,
				comp
			};
		}
		/**
		* Implements ec multiplication using precomputed signed fixed-window wNAF tables.
		* Constant-time: fixed window count with one table addition per window — zero digits feed
		* the fake accumulator — and no doublings; the lookup scans the whole window slice.
		* Scalar bounds are validated by the public entry points ({@link ScalarMultiplier.mulCT},
		* {@link ScalarMultiplier.mulCTBlinded}, {@link ScalarMultiplier.mulUnsafe});
		* signedWindowDigits throws if `n` exceeds the table.
		* @returns real and fake (for const-time) points
		*/
		wnafCachedCT(precomputes, n) {
			const { W, windows, comp } = precomputes;
			const half = 2 ** (W - 1);
			const digits = signedWindowDigits(n, W, windows);
			let p = this.ZERO;
			let f = this.BASE;
			for (let w = 0; w < windows; w++) {
				const digit = digits[w];
				const start = w * half;
				const idx = Math.abs(digit) - 1;
				let sel = comp[start];
				for (let i = 1; i < half; i++) sel = i === idx ? comp[start + i] : sel;
				const neg = sel.negate();
				if (digit === 0) f = f.add(comp[start]);
				else p = p.add(digit < 0 ? neg : sel);
			}
			return {
				p,
				f
			};
		}
		getWnafPrecomputes(W, point, bits, transform) {
			let entries = this.wnafPrecomputes.get(point);
			let comp = entries?.find((entry) => entry.W === W && entry.bits === bits);
			if (!comp) {
				comp = this.buildWnafTable(point, W, bits);
				if (typeof transform === "function") comp = {
					...comp,
					comp: transform(comp.comp)
				};
				if (!entries) {
					entries = [];
					this.wnafPrecomputes.set(point, entries);
				}
				entries.push(comp);
			}
			return comp;
		}
		assertPoint(point) {
			if (!(point instanceof this.Point)) throw new TypeError("\"point\" expected Point instance, got type=" + typeof point);
		}
		validateMulInput(point, scalar) {
			this.assertPoint(point);
			if (!inRange(scalar, _1n$1, this.Point.Fn.ORDER)) throw new Error("invalid scalar");
		}
		runCT(point, n, bits, transform) {
			const W = getWindowSize(point);
			if (W === 1) return this.fixedWindowCT(point, n, bits);
			return this.wnafCachedCT(this.getWnafPrecomputes(W, point, bits, transform), n);
		}
		mulCT(point, scalar, transform) {
			this.validateMulInput(point, scalar);
			return this.runCT(point, scalar, this.bits, transform);
		}
		mulCTBlinded(point, scalar, transform) {
			this.validateMulInput(point, scalar);
			if (this.randomBytes === void 0) throw new Error("randomBytes is required for scalar blinding");
			const bits = this.Point.Fn.BITS + BLIND_BITS;
			const blind = this.randomBytes(BLIND_BYTES);
			if (!isBytes(blind) || blind.length !== BLIND_BYTES) throw new Error("randomBytes returned invalid byte array");
			blind[0] = blind[0] & 63 | 128;
			const n = scalar + bytesToNumberBE(blind) * this.Point.Fn.ORDER;
			return this.runCT(point, n, bits, transform);
		}
		/**
		* Constant-time multiplication `n*point` for an un-precomputed point, via a small fixed window.
		* A cached wNAF table only pays off when reused; a flat 2^FW_WINDOW table (`size-1` adds) is
		* far cheaper to build for a single use. The point-operation sequence is independent of `n`:
		* build the table, then per window exactly FW_WINDOW doublings, a data-oblivious scan over
		* every table entry, and one addition (adds the identity when the window digit is 0 — never
		* skipped).
		*
		* `n` must be `< 2^bits`. Assumes complete addition (adding the identity costs the same as any
		* add), which holds for the Weierstrass/Edwards point types used here. The table is left in
		* projective form (no normalizeZ): normalizing this small a table costs more than the
		* mixed-add savings it would buy for a single multiply.
		* @returns real point `p`; `f` duplicates it only to match {@link wnafCachedCT}'s return shape
		* (this path needs no fake accumulator — its op-count is already scalar-independent).
		*/
		fixedWindowCT(point, n, bits) {
			const W = FW_WINDOW;
			const size = 32;
			const mask = bitMask(W);
			const table = new Array(size);
			table[0] = this.ZERO;
			for (let i = 1; i < size; i++) table[i] = table[i - 1].add(point);
			const windows = Math.ceil(bits / W);
			let acc = this.ZERO;
			for (let window = windows - 1; window >= 0; window--) {
				if (window !== windows - 1) for (let d = 0; d < W; d++) acc = acc.double();
				const digit = Number(n >> BigInt(window * W) & mask);
				let sel = table[0];
				for (let i = 1; i < size; i++) sel = i === digit ? table[i] : sel;
				acc = acc.add(sel);
			}
			return {
				p: acc,
				f: acc
			};
		}
		shouldBlind(point, cofactor) {
			if (this.randomBytes === void 0) return false;
			if (cofactor === _1n$1) return true;
			if (point !== this.BASE) return false;
			if (this.baseCanBeBlinded === void 0) this.baseCanBeBlinded = this.mulUnsafe(this.BASE, this.Point.Fn.ORDER).is0();
			return this.baseCanBeBlinded;
		}
		mulSecret(point, scalar, cofactor, transform) {
			return this.shouldBlind(point, cofactor) ? this.mulCTBlinded(point, scalar, transform) : this.mulCT(point, scalar, transform);
		}
		mulUnsafe(point, scalar, transform) {
			this.assertPoint(point);
			if (!isPosBig(scalar)) throw new Error("invalid scalar");
			const W = getWindowSize(point);
			if (W === 1 || scalar >= this.Point.Fn.ORDER) return mulAddUnsafe(this.Point, [point], [scalar], true);
			const precomputes = this.getWnafPrecomputes(W, point, this.bits, transform);
			return this.wnafCachedCT(precomputes, scalar).p;
		}
		setWindowSize(point, W) {
			this.assertPoint(point);
			validateW(W, this.bits);
			validateTableBytes((Math.ceil((this.bits + BLIND_BITS) / W) + 1) * 2 ** (W - 1), this.Point.Fp.BYTES);
			pointWindowSizes.set(point, W);
			this.wnafPrecomputes.delete(point);
		}
		hasWindowSize(point) {
			return getWindowSize(point) !== 1;
		}
	};
	/**
	* Combined multi-scalar multiplication `Σ scalars[i]⋅points[i]` via interleaved width-4 wNAF
	* (Strauss–Shamir). Every input gets its own table of odd multiples `[1P, 3P, 5P, 7P]` and
	* signed-digit recoding, but all walks share one doubling chain, so total cost is
	* `~bits` doublings + `L⋅bits/5` additions instead of `L⋅bits` doublings for separate
	* multiplications. Intended for the 2-4 point shapes of signature verification
	* (`R = u1⋅G + u2⋅P`); use {@link pippenger} for larger batches.
	*
	* Not constant-time: only for public inputs. Scalars must satisfy `0 <= s < Fn.ORDER`;
	* fold negative signs into the points before calling.
	* @param c - Point constructor.
	* @param points - Array of curve points.
	* @param scalars - Array of non-negative scalars, same length as points.
	* @param allowOversized - Replace the `s < Fn.ORDER` scalar check with a `Fn.ORDER^4` DoS cap.
	*   Off by default. For scalars that must NOT be reduced mod ORDER: torsion checks
	*   (`Fn.ORDER⋅P ≟ O`) and cofactor-clearing multiples. Walk length grows with `bitLen(s)`.
	* @returns Combined multiplication result; identity for empty input.
	* @throws If the point set or scalar set is invalid. {@link Error}
	* @example
	* Combined multi-scalar multiplication via Strauss–Shamir.
	*
	* ```ts
	* import { mulAddUnsafe } from '@noble/curves/abstract/curve.js';
	* import { p256 } from '@noble/curves/nist.js';
	* const G = p256.Point.BASE;
	* const R = mulAddUnsafe(p256.Point, [G, G.double()], [2n, 3n]); // 2⋅G + 3⋅(2⋅G)
	* ```
	*/
	function mulAddUnsafe(c, points, scalars, allowOversized = false) {
		validatePointCons(c);
		validateMSMPoints(points, c);
		abool(allowOversized, "allowOversized");
		validateMSMScalars(scalars, c.Fn, allowOversized ? c.Fn.ORDER ** _4n$1 : void 0);
		if (points.length !== scalars.length) throw new Error("arrays of points and scalars must have equal length");
		const tables = points.map((p) => oddMultiples(p, 4));
		const digits = scalars.map((n) => wnafDigits(n, 4));
		return wnafWalk(c.ZERO, tables, digits);
	}
	function createField(order, field, isLE) {
		if (field) {
			if (field.ORDER !== order) throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
			validateField(field);
			return field;
		} else return Field(order, { isLE });
	}
	/**
	* Validates basic CURVE shape and field membership, then creates fields.
	* This does not prove that the generator is on-curve, that subgroup/order data are consistent, or
	* that the curve equation itself is otherwise sane.
	* @param type - Curve family.
	* @param CURVE - Curve parameters.
	* @param curveOpts - Optional field overrides. See {@link FpFn}:
	*   - `Fp` (optional): Optional base-field override.
	*   - `Fn` (optional): Optional scalar-field override.
	* @param FpFnLE - Whether field encoding is little-endian.
	* @returns Frozen curve parameters and fields.
	* @throws If the curve parameters or field overrides are invalid. {@link Error}
	* @example
	* Build curve fields from raw constants before constructing a curve instance.
	*
	* ```ts
	* const curve = createCurveFields('weierstrass', {
	*   p: 17n,
	*   n: 19n,
	*   h: 1n,
	*   a: 2n,
	*   b: 2n,
	*   Gx: 5n,
	*   Gy: 1n,
	* });
	* ```
	*/
	function createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
		if (type !== "weierstrass" && type !== "edwards") throw new Error("expected curve type \"weierstrass\" or \"edwards\"");
		if (FpFnLE === void 0) FpFnLE = type === "edwards";
		if (!CURVE || typeof CURVE !== "object") throw new Error(`expected valid ${type} CURVE object`);
		validateObject(curveOpts);
		for (const p of [
			"p",
			"n",
			"h"
		]) {
			const val = CURVE[p];
			if (!(isPosBig(val) && val !== _0n$2)) throw new Error(`CURVE.${p} must be positive bigint`);
		}
		const Fp = createField(CURVE.p, curveOpts.Fp, FpFnLE);
		const Fn = createField(CURVE.n, curveOpts.Fn, FpFnLE);
		const params = [
			"Gx",
			"Gy",
			"a",
			type === "weierstrass" ? "b" : "d"
		];
		for (const p of params) if (!Fp.isValid(CURVE[p])) throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
		CURVE = Object.freeze(Object.assign({}, CURVE));
		return {
			CURVE,
			Fp,
			Fn
		};
	}
	/**
	* @param randomSecretKey - Secret-key generator.
	* @param getPublicKey - Public-key derivation helper.
	* @returns Keypair generator.
	* @example
	* Build a `keygen()` helper from existing secret-key and public-key primitives.
	*
	* ```ts
	* import { createKeygen } from '@noble/curves/abstract/curve.js';
	* import { p256 } from '@noble/curves/nist.js';
	* const keygen = createKeygen(p256.utils.randomSecretKey, p256.getPublicKey);
	* const pair = keygen();
	* ```
	*/
	function createKeygen(randomSecretKey, getPublicKey) {
		return function keygen(seed) {
			const secretKey = randomSecretKey(seed);
			return {
				secretKey,
				publicKey: getPublicKey(secretKey)
			};
		};
	}
	// node_modules/@noble/hashes/hmac.js
	/**
	* HMAC: RFC2104 message authentication code.
	* @module
	*/
	/**
	* Internal class for HMAC.
	* Accepts any byte key, although RFC 2104 §3 recommends keys at least
	* `HashLen` bytes long.
	*/
	var _HMAC = class {
		oHash;
		iHash;
		blockLen;
		outputLen;
		canXOF = false;
		finished = false;
		destroyed = false;
		constructor(hash, key) {
			ahash(hash);
			abytes$1(key, void 0, "key");
			this.iHash = hash.create();
			if (typeof this.iHash.update !== "function") throw new Error("expected Hash instance");
			this.blockLen = this.iHash.blockLen;
			this.outputLen = this.iHash.outputLen;
			const blockLen = this.blockLen;
			const pad = new Uint8Array(blockLen);
			pad.set(key.length > blockLen ? hash.create().update(key).digest() : key);
			for (let i = 0; i < pad.length; i++) pad[i] ^= 54;
			this.iHash.update(pad);
			this.oHash = hash.create();
			for (let i = 0; i < pad.length; i++) pad[i] ^= 106;
			this.oHash.update(pad);
			clean(pad);
		}
		update(buf) {
			aexists(this);
			this.iHash.update(buf);
			return this;
		}
		digestInto(out) {
			aexists(this);
			aoutput(out, this);
			this.finished = true;
			const buf = out.subarray(0, this.outputLen);
			this.iHash.digestInto(buf);
			this.oHash.update(buf);
			this.oHash.digestInto(buf);
			this.destroy();
		}
		digest() {
			const out = new Uint8Array(this.oHash.outputLen);
			this.digestInto(out);
			return out;
		}
		_cloneInto(to) {
			to ||= Object.create(Object.getPrototypeOf(this), {});
			const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
			to = to;
			to.finished = finished;
			to.destroyed = destroyed;
			to.blockLen = blockLen;
			to.outputLen = outputLen;
			to.canXOF = canXOF;
			to.oHash = oHash._cloneInto(to.oHash);
			to.iHash = iHash._cloneInto(to.iHash);
			return to;
		}
		clone() {
			return this._cloneInto();
		}
		destroy() {
			this.destroyed = true;
			this.oHash.destroy();
			this.iHash.destroy();
		}
	};
	const hmac = /* @__PURE__ */ (() => {
		const hmac_ = ((hash, key, message) => new _HMAC(hash, key).update(message).digest());
		hmac_.create = (hash, key) => new _HMAC(hash, key);
		return hmac_;
	})();
	// node_modules/@noble/curves/abstract/der.js
	/**
	* ASN.1 DER (Distinguished Encoding Rules) helpers for ECDSA signatures.
	* Only implements the tiny subset needed for `SEQUENCE(INTEGER r, INTEGER s)`.
	* @module
	*/
	/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
	const _0n$1 = /* @__PURE__ */ BigInt(0);
	/**
	* @param m - Error message.
	* @example
	* Throw a DER-specific error when signature parsing encounters invalid bytes.
	*
	* ```ts
	* new DERErr('bad der');
	* ```
	*/
	var DERErr = class extends Error {
		constructor(m = "") {
			super(m);
		}
	};
	const _DER = {
		Err: DERErr,
		_tlv: {
			encode: (tag, data) => {
				const { Err: E } = _DER;
				asafenumber(tag, "tag");
				if (tag < 0 || tag > 255) throw new E("tlv.encode: wrong tag");
				astring(data, "data");
				if (data.length & 1) throw new E("tlv.encode: unpadded data");
				const dataLen = data.length / 2;
				const len = numberToHexUnpadded(dataLen);
				if (len.length / 2 & 128) throw new E("tlv.encode: long form length too big");
				const lenLen = dataLen > 127 ? numberToHexUnpadded(len.length / 2 | 128) : "";
				return numberToHexUnpadded(tag) + lenLen + len + data;
			},
			decode(tag, data) {
				const { Err: E } = _DER;
				data = abytes(data, void 0, "DER data");
				let pos = 0;
				if (tag < 0 || tag > 255) throw new E("tlv.decode: wrong tag");
				if (data.length < 2 || data[pos++] !== tag) throw new E("tlv.decode: wrong tlv");
				const first = data[pos++];
				const isLong = !!(first & 128);
				let length = 0;
				if (!isLong) length = first;
				else {
					const lenLen = first & 127;
					if (!lenLen) throw new E("tlv.decode(long): indefinite length not supported");
					if (lenLen > 4) throw new E("tlv.decode(long): byte length is too big");
					const lengthBytes = data.subarray(pos, pos + lenLen);
					if (lengthBytes.length !== lenLen) throw new E("tlv.decode: length bytes not complete");
					if (lengthBytes[0] === 0) throw new E("tlv.decode(long): zero leftmost byte");
					for (const b of lengthBytes) length = length << 8 | b;
					pos += lenLen;
					if (length < 128) throw new E("tlv.decode(long): not minimal encoding");
				}
				const v = data.subarray(pos, pos + length);
				if (v.length !== length) throw new E("tlv.decode: wrong value length");
				return {
					v,
					l: data.subarray(pos + length)
				};
			}
		},
		_int: {
			encode(num) {
				const { Err: E } = _DER;
				abignumber(num);
				if (num < _0n$1) throw new E("integer: negative integers are not allowed");
				let hex = numberToHexUnpadded(num);
				if (Number.parseInt(hex[0], 16) & 8) hex = "00" + hex;
				if (hex.length & 1) throw new E("unexpected DER parsing assertion: unpadded hex");
				return hex;
			},
			decode(data) {
				const { Err: E } = _DER;
				if (data.length < 1) throw new E("invalid signature integer: empty");
				if (data[0] & 128) throw new E("invalid signature integer: negative");
				if (data.length > 1 && data[0] === 0 && !(data[1] & 128)) throw new E("invalid signature integer: unnecessary leading zero");
				return bytesToNumberBE(data);
			}
		},
		toSig(bytes, maxScalarBytes) {
			const { Err: E, _int: int, _tlv: tlv } = _DER;
			if (maxScalarBytes !== void 0) {
				asafenumber(maxScalarBytes, "maxScalarBytes");
				if (maxScalarBytes < 1) throw new E("invalid signature: maxScalarBytes must be positive");
			}
			const data = abytes(bytes, void 0, "signature");
			const { v: seqBytes, l: seqLeftBytes } = tlv.decode(48, data);
			if (seqLeftBytes.length) throw new E("invalid signature: left bytes after parsing");
			const { v: rBytes, l: rLeftBytes } = tlv.decode(2, seqBytes);
			const { v: sBytes, l: sLeftBytes } = tlv.decode(2, rLeftBytes);
			if (sLeftBytes.length) throw new E("invalid signature: left bytes after parsing");
			if (maxScalarBytes !== void 0 && (rBytes.length > maxScalarBytes || sBytes.length > maxScalarBytes)) throw new E("invalid signature: integer too large");
			return {
				r: int.decode(rBytes),
				s: int.decode(sBytes)
			};
		},
		hexFromSig(sig) {
			const { _tlv: tlv, _int: int } = _DER;
			validateObject(sig, {
				r: "bigint",
				s: "bigint"
			}, {}, "sig");
			const seq = tlv.encode(2, int.encode(sig.r)) + tlv.encode(2, int.encode(sig.s));
			return tlv.encode(48, seq);
		}
	};
	/**
	* ASN.1 DER encoding utilities. ASN is very complex & fragile. Format:
	*
	*     [0x30 (SEQUENCE), bytelength, 0x02 (INTEGER), intLength, R, 0x02 (INTEGER), intLength, S]
	*
	* Docs: {@link https://letsencrypt.org/docs/a-warm-welcome-to-asn1-and-der/ | Let's Encrypt ASN.1 guide} and
	* {@link https://luca.ntop.org/Teaching/Appunti/asn1.html | Luca Deri's ASN.1 notes}.
	* @example
	* ASN.1 DER encoding utilities.
	*
	* ```ts
	* const der = DER.hexFromSig({ r: 1n, s: 2n });
	* ```
	*/
	const DER = /* @__PURE__ */ (() => {
		Object.freeze(_DER._tlv);
		Object.freeze(_DER._int);
		return Object.freeze(_DER);
	})();
	// node_modules/@noble/curves/abstract/weierstrass.js
	/**
	* Short Weierstrass curve methods. The formula is: y² = x³ + ax + b.
	*
	* ### Design rationale for types
	*
	* * Interaction between classes from different curves should fail:
	*   `k256.Point.BASE.add(p256.Point.BASE)`
	* * For this purpose we want to use `instanceof` operator, which is fast and works during runtime
	* * Different calls of `curve()` would return different classes -
	*   `curve(params) !== curve(params)`: if somebody decided to monkey-patch their curve,
	*   it won't affect others
	*
	* TypeScript can't infer types for classes created inside a function. Classes is one instance
	* of nominative types in TypeScript and interfaces only check for shape, so it's hard to create
	* unique type for every function call.
	*
	* We can use generic types via some param, like curve opts, but that would:
	*     1. Enable interaction between `curve(params)` and `curve(params)` (curves of same params)
	*     which is hard to debug.
	*     2. Params can be generic and we can't enforce them to be constant value:
	*     if somebody creates curve from non-constant params,
	*     it would be allowed to interact with other curves with non-constant params
	*
	* @todo https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-7.html#unique-symbol
	* @module
	*/
	/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
	const divNearest = (num, den) => (num + (num >= 0 ? den : -den) / _2n$1) / den;
	/** Splits scalar for GLV endomorphism. */
	function _splitEndoScalar(k, basis, n) {
		aInRange("scalar", k, _0n, n);
		const [[a1, b1], [a2, b2]] = basis;
		const c1 = divNearest(b2 * k, n);
		const c2 = divNearest(-b1 * k, n);
		let k1 = k - c1 * a1 - c2 * a2;
		let k2 = -c1 * b1 - c2 * b2;
		const k1neg = k1 < _0n;
		const k2neg = k2 < _0n;
		if (k1neg) k1 = -k1;
		if (k2neg) k2 = -k2;
		const MAX_NUM = bitMask(Math.ceil(bitLen(n) / 2)) + _1n;
		if (k1 < _0n || k1 >= MAX_NUM || k2 < _0n || k2 >= MAX_NUM) throw new Error("splitScalar (endomorphism): failed for k");
		return {
			k1neg,
			k1,
			k2neg,
			k2
		};
	}
	function validateSigFormat(format) {
		if (![
			"compact",
			"recovered",
			"der"
		].includes(format)) throw new Error("Signature format must be \"compact\", \"recovered\", or \"der\"");
		return format;
	}
	function validateSigOpts(opts, def) {
		validateObject(opts);
		const optsn = {};
		for (let optName of Object.keys(def)) optsn[optName] = opts[optName] === void 0 ? def[optName] : opts[optName];
		abool(optsn.lowS, "lowS");
		abool(optsn.prehash, "prehash");
		if (optsn.format !== void 0) validateSigFormat(optsn.format);
		return optsn;
	}
	const _0n = /* @__PURE__ */ BigInt(0);
	const _1n = /* @__PURE__ */ BigInt(1);
	const _2n$1 = /* @__PURE__ */ BigInt(2);
	const _3n = /* @__PURE__ */ BigInt(3);
	const _4n = /* @__PURE__ */ BigInt(4);
	/**
	* Creates weierstrass Point constructor, based on specified curve options.
	*
	* See {@link WeierstrassOpts}.
	* @param params - Curve parameters. See {@link WeierstrassOpts}.
	* @param extraOpts - Optional helpers and overrides. See {@link WeierstrassExtraOpts}.
	* @returns Weierstrass point constructor.
	* @throws If the curve parameters, overrides, or point codecs are invalid. {@link Error}
	*
	* @example
	* Construct a point type from explicit Weierstrass curve parameters.
	*
	* ```js
	* const opts = {
	*   p: 0xfffffffffffffffffffffffffffffffeffffac73n,
	*   n: 0x100000000000000000001b8fa16dfab9aca16b6b3n,
	*   h: 1n,
	*   a: 0n,
	*   b: 7n,
	*   Gx: 0x3b4c382ce37aa192a4019e763036f4f5dd4d7ebbn,
	*   Gy: 0x938cf935318fdced6bc28286531733c3f03c4feen,
	* };
	* const secp160k1_Point = weierstrass(opts);
	* ```
	*/
	function weierstrass(params, extraOpts = {}) {
		const validated = createCurveFields("weierstrass", params, extraOpts);
		const Fp = validated.Fp;
		const Fn = validated.Fn;
		let CURVE = validated.CURVE;
		const { h: cofactor, n: CURVE_ORDER } = CURVE;
		validateObject(extraOpts, {}, {
			allowInfinityPoint: "boolean",
			clearCofactor: "function",
			isTorsionFree: "function",
			fromBytes: "function",
			toBytes: "function",
			endo: "object",
			randomBytes: "function"
		});
		const { endo: endoOpts, allowInfinityPoint, clearCofactor, isTorsionFree, fromBytes, toBytes } = extraOpts;
		const randomBytes$2 = extraOpts.randomBytes === void 0 ? randomBytes : extraOpts.randomBytes;
		if (endoOpts) {
			if (!Fp.is0(CURVE.a) || typeof endoOpts.beta !== "bigint" || !Array.isArray(endoOpts.basises)) throw new Error("invalid endo: expected \"beta\": bigint and \"basises\": array");
		}
		const endo = endoOpts ? {
			beta: endoOpts.beta,
			basises: endoOpts.basises.map((basis) => [...basis])
		} : void 0;
		const lengths = getWLengths(Fp, Fn);
		function assertCompressionIsSupported() {
			if (!Fp.isOdd) throw new Error("compression is not supported: Field does not have .isOdd()");
		}
		function pointToBytes(_c, point, isCompressed) {
			if (point.is0()) {
				if (!allowInfinityPoint) throw new Error("bad point: ZERO");
				return Uint8Array.of(0);
			}
			const { x, y } = point.toAffine();
			const bx = Fp.toBytes(x);
			abool(isCompressed, "isCompressed");
			if (isCompressed) {
				assertCompressionIsSupported();
				const hasEvenY = !Fp.isOdd(y);
				return concatBytes(pprefix(hasEvenY), bx);
			} else return concatBytes(Uint8Array.of(4), bx, Fp.toBytes(y));
		}
		function pointFromBytes(bytes) {
			abytes(bytes, void 0, "Point");
			const { publicKey: comp, publicKeyUncompressed: uncomp } = lengths;
			const length = bytes.length;
			const head = bytes[0];
			const tail = bytes.subarray(1);
			if (allowInfinityPoint && length === 1 && head === 0) return {
				x: Fp.ZERO,
				y: Fp.ZERO
			};
			if (length === comp && (head === 2 || head === 3)) {
				const x = Fp.fromBytes(tail);
				if (!Fp.isValid(x)) throw new Error("bad point: is not on curve, wrong x");
				const y2 = weierstrassEquation(x);
				let y;
				try {
					y = Fp.sqrt(y2);
				} catch (sqrtError) {
					const err = sqrtError instanceof Error ? ": " + sqrtError.message : "";
					throw new Error("bad point: is not on curve, sqrt error" + err);
				}
				assertCompressionIsSupported();
				const evenY = Fp.isOdd(y);
				if ((head & 1) === 1 !== evenY) y = Fp.neg(y);
				return {
					x,
					y
				};
			} else if (length === uncomp && head === 4) {
				const L = Fp.BYTES;
				const x = Fp.fromBytes(tail.subarray(0, L));
				const y = Fp.fromBytes(tail.subarray(L, L * 2));
				if (!isValidXY(x, y)) throw new Error("bad point: is not on curve");
				return {
					x,
					y
				};
			} else throw new Error(`bad point: got length ${length}, expected compressed=${comp} or uncompressed=${uncomp}`);
		}
		const encodePoint = toBytes === void 0 ? pointToBytes : toBytes;
		const decodePoint = fromBytes === void 0 ? pointFromBytes : fromBytes;
		const b3 = Fp.mul(CURVE.b, _3n);
		const mulA = Fp.is0(CURVE.a) ? (_) => Fp.ZERO : (x) => Fp.mul(CURVE.a, x);
		function weierstrassEquation(x) {
			const x2 = Fp.sqr(x);
			const x3 = Fp.mul(x2, x);
			return Fp.add(Fp.add(x3, Fp.mul(x, CURVE.a)), CURVE.b);
		}
		/** Checks whether equation holds for given x, y: y² == x³ + ax + b */
		function isValidXY(x, y) {
			const left = Fp.sqr(y);
			const right = weierstrassEquation(x);
			return Fp.eql(left, right);
		}
		if (!isValidXY(CURVE.Gx, CURVE.Gy)) throw new Error("bad curve params: generator point");
		const _4a3 = Fp.mul(Fp.pow(CURVE.a, _3n), _4n);
		const _27b2 = Fp.mul(Fp.sqr(CURVE.b), BigInt(27));
		if (Fp.is0(Fp.add(_4a3, _27b2))) throw new Error("bad curve params: a or b");
		/** Asserts coordinate is valid: 0 <= n < Fp.ORDER. */
		function acoord(title, n, banZero = false) {
			if (!Fp.isValid(n) || banZero && Fp.is0(n)) throw new Error(`bad point coordinate ${title}`);
			return typeof n === "object" && n !== null ? Fp.create(n) : n;
		}
		function aprjpoint(other) {
			if (!(other instanceof Point)) throw new Error("Weierstrass Point expected");
		}
		function splitEndoScalarN(k) {
			if (!endo || !endo.basises) throw new Error("no endo");
			return _splitEndoScalar(k, endo.basises, Fn.ORDER);
		}
		/**
		* Appends a (point, scalar) pair to the inputs of a vartime wNAF walk
		* ({@link mulAddUnsafe}). With GLV endomorphism the scalar is split into two half-width
		* pairs against P and ψ(P) = (β⋅x, y), halving the walk's shared doubling chain;
		* split signs fold into the points.
		*/
		function pushWnafPair(points, scalars, p, k) {
			if (!Fn.isValid(k)) throw new RangeError("invalid scalar: out of range");
			if (endo) {
				const { k1neg, k1, k2neg, k2 } = splitEndoScalarN(k);
				const psi = new Point(Fp.mul(p.X, endo.beta), p.Y, p.Z);
				points.push(k1neg ? p.negate() : p, k2neg ? psi.negate() : psi);
				scalars.push(k1, k2);
			} else {
				points.push(p);
				scalars.push(k);
			}
		}
		const validityCache = /* @__PURE__ */ new WeakSet();
		/**
		* Projective Point works in 3d / projective (homogeneous) coordinates:(X, Y, Z) ∋ (x=X/Z, y=Y/Z).
		* Default Point works in 2d / affine coordinates: (x, y).
		* We're doing calculations in projective, because its operations don't require costly inversion.
		*/
		class Point {
			static BASE = new Point(CURVE.Gx, CURVE.Gy, Fp.ONE);
			static ZERO = new Point(Fp.ZERO, Fp.ONE, Fp.ZERO);
			static Fp = Fp;
			static Fn = Fn;
			X;
			Y;
			Z;
			/** Does NOT validate if the point is valid. Use `.assertValidity()`. */
			constructor(X, Y, Z) {
				this.X = acoord("x", X);
				this.Y = acoord("y", Y, true);
				this.Z = acoord("z", Z);
				Object.freeze(this);
			}
			static CURVE() {
				return CURVE;
			}
			/** Does NOT validate if the point is valid. Use `.assertValidity()`. */
			static fromAffine(p) {
				const { x, y } = p || {};
				if (!p || !Fp.isValid(x) || !Fp.isValid(y)) throw new Error("invalid affine point");
				if (p instanceof Point) throw new Error("projective point not allowed");
				if (Fp.is0(x) && Fp.is0(y)) return Point.ZERO;
				return new Point(x, y, Fp.ONE);
			}
			static fromBytes(bytes) {
				const P = Point.fromAffine(decodePoint(abytes(bytes, void 0, "point")));
				P.assertValidity();
				return P;
			}
			static fromHex(hex) {
				return Point.fromBytes(hexToBytes(hex));
			}
			get x() {
				return this.toAffine().x;
			}
			get y() {
				return this.toAffine().y;
			}
			/**
			* @param isLazy - true will defer table computation until the first multiplication
			*/
			precompute(windowSize = 6, isLazy = true) {
				wnaf.setWindowSize(this, windowSize);
				if (!isLazy) this.multiply(_3n);
				return this;
			}
			/** A point on curve is valid if it conforms to equation. */
			assertValidity() {
				const p = this;
				if (p.is0()) {
					if (allowInfinityPoint && Fp.is0(p.X) && Fp.eql(p.Y, Fp.ONE) && Fp.is0(p.Z)) return;
					throw new Error("bad point: ZERO");
				}
				if (validityCache.has(p)) return;
				const { x, y } = p.toAffine();
				if (!Fp.isValid(x) || !Fp.isValid(y)) throw new Error("bad point: x or y not field elements");
				if (!isValidXY(x, y)) throw new Error("bad point: equation left != right");
				if (!p.isTorsionFree()) throw new Error("bad point: not in prime-order subgroup");
				validityCache.add(p);
			}
			hasEvenY() {
				const { y } = this.toAffine();
				if (!Fp.isOdd) throw new Error("Field doesn't support isOdd");
				return !Fp.isOdd(y);
			}
			/** Compare one point to another. */
			equals(other) {
				aprjpoint(other);
				const { X: X1, Y: Y1, Z: Z1 } = this;
				const { X: X2, Y: Y2, Z: Z2 } = other;
				const U1 = Fp.eql(Fp.mul(X1, Z2), Fp.mul(X2, Z1));
				const U2 = Fp.eql(Fp.mul(Y1, Z2), Fp.mul(Y2, Z1));
				return U1 && U2;
			}
			/** Flips point to one corresponding to (x, -y) in Affine coordinates. */
			negate() {
				return new Point(this.X, Fp.neg(this.Y), this.Z);
			}
			double() {
				const { X: X1, Y: Y1, Z: Z1 } = this;
				let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO;
				let t0 = Fp.mul(X1, X1);
				let t1 = Fp.mul(Y1, Y1);
				let t2 = Fp.mul(Z1, Z1);
				let t3 = Fp.mul(X1, Y1);
				t3 = Fp.add(t3, t3);
				Z3 = Fp.mul(X1, Z1);
				Z3 = Fp.add(Z3, Z3);
				X3 = mulA(Z3);
				Y3 = Fp.mul(b3, t2);
				Y3 = Fp.add(X3, Y3);
				X3 = Fp.sub(t1, Y3);
				Y3 = Fp.add(t1, Y3);
				Y3 = Fp.mul(X3, Y3);
				X3 = Fp.mul(t3, X3);
				Z3 = Fp.mul(b3, Z3);
				t2 = mulA(t2);
				t3 = Fp.sub(t0, t2);
				t3 = mulA(t3);
				t3 = Fp.add(t3, Z3);
				Z3 = Fp.add(t0, t0);
				t0 = Fp.add(Z3, t0);
				t0 = Fp.add(t0, t2);
				t0 = Fp.mul(t0, t3);
				Y3 = Fp.add(Y3, t0);
				t2 = Fp.mul(Y1, Z1);
				t2 = Fp.add(t2, t2);
				t0 = Fp.mul(t2, t3);
				X3 = Fp.sub(X3, t0);
				Z3 = Fp.mul(t2, t1);
				Z3 = Fp.add(Z3, Z3);
				Z3 = Fp.add(Z3, Z3);
				return new Point(X3, Y3, Z3);
			}
			add(other) {
				aprjpoint(other);
				const { X: X1, Y: Y1, Z: Z1 } = this;
				const { X: X2, Y: Y2, Z: Z2 } = other;
				let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO;
				let t0 = Fp.mul(X1, X2);
				let t1 = Fp.mul(Y1, Y2);
				let t2 = Fp.mul(Z1, Z2);
				let t3 = Fp.add(X1, Y1);
				let t4 = Fp.add(X2, Y2);
				t3 = Fp.mul(t3, t4);
				t4 = Fp.add(t0, t1);
				t3 = Fp.sub(t3, t4);
				t4 = Fp.add(X1, Z1);
				let t5 = Fp.add(X2, Z2);
				t4 = Fp.mul(t4, t5);
				t5 = Fp.add(t0, t2);
				t4 = Fp.sub(t4, t5);
				t5 = Fp.add(Y1, Z1);
				X3 = Fp.add(Y2, Z2);
				t5 = Fp.mul(t5, X3);
				X3 = Fp.add(t1, t2);
				t5 = Fp.sub(t5, X3);
				Z3 = mulA(t4);
				X3 = Fp.mul(b3, t2);
				Z3 = Fp.add(X3, Z3);
				X3 = Fp.sub(t1, Z3);
				Z3 = Fp.add(t1, Z3);
				Y3 = Fp.mul(X3, Z3);
				t1 = Fp.add(t0, t0);
				t1 = Fp.add(t1, t0);
				t2 = mulA(t2);
				t4 = Fp.mul(b3, t4);
				t1 = Fp.add(t1, t2);
				t2 = Fp.sub(t0, t2);
				t2 = mulA(t2);
				t4 = Fp.add(t4, t2);
				t0 = Fp.mul(t1, t4);
				Y3 = Fp.add(Y3, t0);
				t0 = Fp.mul(t5, t4);
				X3 = Fp.mul(t3, X3);
				X3 = Fp.sub(X3, t0);
				t0 = Fp.mul(t3, t1);
				Z3 = Fp.mul(t5, Z3);
				Z3 = Fp.add(Z3, t0);
				return new Point(X3, Y3, Z3);
			}
			subtract(other) {
				aprjpoint(other);
				return this.add(other.negate());
			}
			is0() {
				return this.equals(Point.ZERO);
			}
			/**
			* Constant time multiplication.
			* Uses precomputed tables (signed fixed-window wNAF) when available.
			* Uses scalar blinding and avoids endomorphism splitting in the secret-scalar path.
			* @param scalar - by which the point would be multiplied
			* @returns New point
			*/
			multiply(scalar) {
				if (!Fn.isValidNot0(scalar)) throw new RangeError("invalid scalar: out of range");
				const { p, f } = wnaf.mulSecret(this, scalar, cofactor, normalize);
				return normalize([p, f])[0];
			}
			/**
			* Non-constant-time multiplication. Uses width-4 wNAF with GLV endomorphism splitting
			* when available (two half-width scalars sharing one halved doubling chain).
			* It's faster, but should only be used when you don't care about
			* an exposed secret key e.g. sig verification, which works over *public* keys.
			*/
			multiplyUnsafe(scalar) {
				const p = this;
				const sc = scalar;
				if (!Fn.isValid(sc)) throw new RangeError("invalid scalar: out of range");
				if (sc === _0n || p.is0()) return Point.ZERO;
				if (sc === _1n) return p;
				if (wnaf.hasWindowSize(this)) return wnaf.mulUnsafe(p, sc, normalize);
				const points = [];
				const scalars = [];
				pushWnafPair(points, scalars, p, sc);
				return mulAddUnsafe(Point, points, scalars);
			}
			/**
			* Non-constant-time double-scalar multiplication `a⋅this + b⋅other` (Strauss–Shamir).
			* Both walks share one doubling chain via {@link mulAddUnsafe}, and GLV endomorphism
			* (when available) halves the chain again by splitting each scalar into two half-width
			* parts. Used by ECDSA verification and public-key recovery for `R = u1⋅G + u2⋅P`.
			* Only for public scalars.
			*/
			mulAddUnsafe(a, other, b) {
				aprjpoint(other);
				const points = [];
				const scalars = [];
				pushWnafPair(points, scalars, this, a);
				pushWnafPair(points, scalars, other, b);
				return mulAddUnsafe(Point, points, scalars);
			}
			/**
			* Converts Projective point to affine (x, y) coordinates.
			* (X, Y, Z) ∋ (x=X/Z, y=Y/Z).
			* @param invertedZ - Z^-1 (inverted zero) - optional, precomputation is useful for invertBatch
			*/
			toAffine(invertedZ) {
				const p = this;
				let iz = invertedZ;
				if (iz != null && !Fp.isValid(iz)) throw new RangeError("\"invertedZ\" expected valid field element");
				const { X, Y, Z } = p;
				if (Fp.eql(Z, Fp.ONE)) return {
					x: X,
					y: Y
				};
				const is0 = p.is0();
				if (iz == null) iz = is0 ? Fp.ONE : Fp.inv(Z);
				const x = Fp.mul(X, iz);
				const y = Fp.mul(Y, iz);
				const zz = Fp.mul(Z, iz);
				if (is0) return {
					x: Fp.ZERO,
					y: Fp.ZERO
				};
				if (!Fp.eql(zz, Fp.ONE)) throw new Error("invZ was invalid");
				return {
					x,
					y
				};
			}
			/**
			* Checks whether Point is free of torsion elements (is in prime subgroup).
			* Always torsion-free for cofactor=1 curves.
			*/
			isTorsionFree() {
				if (cofactor === _1n) return true;
				if (isTorsionFree) return isTorsionFree(Point, this);
				return wnaf.mulUnsafe(this, CURVE_ORDER).is0();
			}
			clearCofactor() {
				if (cofactor === _1n) return this;
				if (clearCofactor) return clearCofactor(Point, this);
				return this.multiplyUnsafe(cofactor);
			}
			isSmallOrder() {
				if (cofactor === _1n) return this.is0();
				return this.clearCofactor().is0();
			}
			toBytes(isCompressed = true) {
				abool(isCompressed, "isCompressed");
				this.assertValidity();
				return encodePoint(Point, this, isCompressed);
			}
			toHex(isCompressed = true) {
				return bytesToHex(this.toBytes(isCompressed));
			}
			toString() {
				return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
			}
		}
		const normalize = (points) => normalizeZ(Point, points);
		const wnaf = new ScalarMultiplier(Point, randomBytes$2);
		if (wnaf.bits >= 6) Point.BASE.precompute(6);
		Object.freeze(Point.prototype);
		Object.freeze(Point);
		return Point;
	}
	function pprefix(hasEvenY) {
		return Uint8Array.of(hasEvenY ? 2 : 3);
	}
	function getWLengths(Fp, Fn) {
		return {
			secretKey: Fn.BYTES,
			publicKey: 1 + Fp.BYTES,
			publicKeyUncompressed: 1 + 2 * Fp.BYTES,
			publicKeyHasPrefix: true,
			signature: 2 * Fn.BYTES
		};
	}
	/**
	* Sometimes users only need getPublicKey, getSharedSecret, and secret key handling.
	* This helper ensures no signature functionality is present. Less code, smaller bundle size.
	* @param Point - Weierstrass point constructor.
	* @param ecdhOpts - Optional randomness helpers:
	*   - `randomBytes` (optional): Optional RNG override.
	* @returns ECDH helper namespace.
	* @example
	* Sometimes users only need getPublicKey, getSharedSecret, and secret key handling.
	*
	* ```ts
	* import { ecdh } from '@noble/curves/abstract/weierstrass.js';
	* import { p256 } from '@noble/curves/nist.js';
	* const dh = ecdh(p256.Point);
	* const alice = dh.keygen();
	* const shared = dh.getSharedSecret(alice.secretKey, alice.publicKey);
	* ```
	*/
	function ecdh(Point, ecdhOpts = {}) {
		validatePointCons(Point);
		const { Fn } = Point;
		const randomBytes_ = ecdhOpts.randomBytes === void 0 ? randomBytes : ecdhOpts.randomBytes;
		const lengths = Object.assign(getWLengths(Point.Fp, Fn), { seed: Math.max(getMinHashLength(Fn.ORDER), 16) });
		function isValidSecretKey(secretKey) {
			try {
				const num = Fn.fromBytes(secretKey);
				return Fn.isValidNot0(num);
			} catch (error) {
				return false;
			}
		}
		function isValidPublicKey(publicKey, isCompressed) {
			const { publicKey: comp, publicKeyUncompressed } = lengths;
			try {
				const l = publicKey.length;
				if (isCompressed === true && l !== comp) return false;
				if (isCompressed === false && l !== publicKeyUncompressed) return false;
				return !Point.fromBytes(publicKey).is0();
			} catch (error) {
				return false;
			}
		}
		/**
		* Produces cryptographically secure secret key from random of size
		* (groupLen + ceil(groupLen / 2)) with modulo bias being negligible.
		*/
		function randomSecretKey(seed) {
			seed = seed === void 0 ? randomBytes_(lengths.seed) : seed;
			return mapHashToField(abytes(seed, lengths.seed, "seed"), Fn.ORDER);
		}
		/**
		* Computes public key for a secret key. Checks for validity of the secret key.
		* @param isCompressed - whether to return compact (default), or full key
		* @returns Public key, full when isCompressed=false; short when isCompressed=true
		*/
		function getPublicKey(secretKey, isCompressed = true) {
			return Point.BASE.multiply(Fn.fromBytes(secretKey)).toBytes(isCompressed);
		}
		/**
		* Quick and dirty check for item being public key. Does not validate hex, or being on-curve.
		*/
		function isProbPub(item) {
			const { secretKey, publicKey, publicKeyUncompressed } = lengths;
			const allowedLengths = Fn._lengths;
			if (!isBytes(item)) return void 0;
			const l = abytes(item, void 0, "key").length;
			const isPub = l === publicKey || l === publicKeyUncompressed;
			const isSec = l === secretKey || !!allowedLengths?.includes(l);
			if (isPub && isSec) return void 0;
			return isPub;
		}
		/**
		* ECDH (Elliptic Curve Diffie Hellman).
		* Computes encoded shared point from secret key A and public key B.
		* Checks: 1) secret key validity 2) shared key is on-curve.
		* Does NOT hash the result or expose the SEC 1 x-coordinate-only `z`.
		* Returns the encoded shared point on purpose: callers that need `x_P`
		* can derive it from the encoded point, but `x_P` alone cannot recover the
		* point/parity back.
		* This helper only exposes the fully validated public-key path, not cofactor DH.
		* @param isCompressed - whether to return compact (default), or full key
		* @returns shared point encoding
		*/
		function getSharedSecret(secretKeyA, publicKeyB, isCompressed = true) {
			if (isProbPub(secretKeyA) === true) throw new Error("first arg must be private key");
			if (isProbPub(publicKeyB) === false) throw new Error("second arg must be public key");
			const s = Fn.fromBytes(secretKeyA);
			const b = Point.fromBytes(publicKeyB);
			if (b.is0()) throw new Error("invalid public key: point at infinity");
			return b.multiply(s).toBytes(isCompressed);
		}
		const utils = {
			isValidSecretKey,
			isValidPublicKey,
			randomSecretKey
		};
		const keygen = createKeygen(randomSecretKey, getPublicKey);
		Object.freeze(utils);
		Object.freeze(lengths);
		return Object.freeze({
			getPublicKey,
			getSharedSecret,
			keygen,
			Point,
			utils,
			lengths
		});
	}
	/**
	* Creates ECDSA signing interface for given elliptic curve `Point` and `hash` function.
	*
	* @param Point - created using {@link weierstrass} function
	* @param hash - used for 1) message prehash-ing 2) k generation in `sign`, using hmac_drbg(hash)
	* @param ecdsaOpts - rarely needed, see {@link ECDSAOpts}:
	*   - `lowS`: Default low-S policy.
	*   - `hmac`: HMAC implementation used by RFC6979 DRBG.
	*   - `randomBytes`: Optional RNG override.
	*   - `bits2int`: Optional hash-to-int conversion override.
	*   - `bits2int_modN`: Optional hash-to-int-mod-n conversion override.
	*
	* @returns ECDSA helper namespace.
	* @example
	* Create an ECDSA signer/verifier bundle for one curve implementation.
	*
	* ```ts
	* import { ecdsa } from '@noble/curves/abstract/weierstrass.js';
	* import { p256 } from '@noble/curves/nist.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const p256ecdsa = ecdsa(p256.Point, sha256);
	* const { secretKey, publicKey } = p256ecdsa.keygen();
	* const msg = new TextEncoder().encode('hello noble');
	* const sig = p256ecdsa.sign(msg, secretKey);
	* const isValid = p256ecdsa.verify(sig, msg, publicKey);
	* ```
	*/
	function ecdsa(Point, hash, ecdsaOpts = {}) {
		validatePointCons(Point);
		const hash_ = hash;
		ahash(hash_);
		validateObject(ecdsaOpts, {}, {
			hmac: "function",
			lowS: "boolean",
			randomBytes: "function",
			bits2int: "function",
			bits2int_modN: "function"
		});
		const opts = Object.assign({}, ecdsaOpts);
		const randomBytes$3 = opts.randomBytes === void 0 ? randomBytes : opts.randomBytes;
		const hmac$1 = opts.hmac === void 0 ? (key, msg) => hmac(hash_, key, msg) : opts.hmac;
		const { Fp, Fn } = Point;
		const { ORDER: CURVE_ORDER, BITS: fnBits } = Fn;
		const blindLength = getMinHashLength(CURVE_ORDER);
		const csprng = probeRandomBytes(randomBytes$3, blindLength);
		const { keygen, getPublicKey, getSharedSecret, utils, lengths } = ecdh(Point, opts);
		const defaultSigOpts = {
			prehash: true,
			lowS: typeof opts.lowS === "boolean" ? opts.lowS : true,
			format: "compact",
			extraEntropy: false
		};
		const hasLargeRecoveryLifts = CURVE_ORDER * _2n$1 + _1n < Fp.ORDER;
		function isBiggerThanHalfOrder(number) {
			return number > CURVE_ORDER >> _1n;
		}
		function validateRS(title, num) {
			if (!Fn.isValidNot0(num)) throw new Error(`invalid signature ${title}: out of range 1..Point.Fn.ORDER`);
			return num;
		}
		function assertFieldSignIsSupported() {
			if (!Fp.isOdd) throw new Error("Field doesn't support isOdd");
		}
		function getRecoveryBit(x, y, r) {
			assertFieldSignIsSupported();
			return (x === r ? 0 : 2) | Number(Fp.isOdd(y));
		}
		function assertRecoverableCurve() {
			if (hasLargeRecoveryLifts) throw new Error("\"recovered\" sig type is not supported for cofactor >2 curves");
		}
		function validateSigLength(bytes, format) {
			validateSigFormat(format);
			const size = lengths.signature;
			const sizer = format === "compact" ? size : format === "recovered" ? size + 1 : void 0;
			return abytes(bytes, sizer);
		}
		/**
		* ECDSA signature with its (r, s) properties. Supports compact, recovered & DER representations.
		*/
		class Signature {
			r;
			s;
			recovery;
			constructor(r, s, recovery) {
				this.r = validateRS("r", r);
				this.s = validateRS("s", s);
				if (recovery != null) {
					assertRecoverableCurve();
					if (![
						0,
						1,
						2,
						3
					].includes(recovery)) throw new Error("invalid recovery id");
					this.recovery = recovery;
				}
				Object.freeze(this);
			}
			static fromBytes(bytes, format = defaultSigOpts.format) {
				validateSigLength(bytes, format);
				let recid;
				if (format === "der") {
					if (bytes.length > 2 * Fn.BYTES + 16) throw new DER.Err("invalid signature: DER signature too long");
					const { r, s } = DER.toSig(abytes(bytes), Fn.BYTES + 1);
					return new Signature(r, s);
				}
				if (format === "recovered") {
					recid = bytes[0];
					format = "compact";
					bytes = bytes.subarray(1);
				}
				const L = lengths.signature / 2;
				const r = bytes.subarray(0, L);
				const s = bytes.subarray(L, L * 2);
				return new Signature(Fn.fromBytes(r), Fn.fromBytes(s), recid);
			}
			static fromHex(hex, format) {
				return this.fromBytes(hexToBytes(hex), format);
			}
			assertRecovery() {
				const { recovery } = this;
				if (recovery == null) throw new Error("invalid recovery id: must be present");
				return recovery;
			}
			addRecoveryBit(recovery) {
				return new Signature(this.r, this.s, recovery);
			}
			recoverPublicKey(messageHash) {
				const { r, s } = this;
				const recovery = this.assertRecovery();
				const radj = recovery === 2 || recovery === 3 ? r + CURVE_ORDER : r;
				if (!Fp.isValid(radj)) throw new Error("invalid recovery id: sig.r+curve.n != R.x");
				const x = Fp.toBytes(radj);
				const R = Point.fromBytes(concatBytes(pprefix((recovery & 1) === 0), x));
				const ir = Fn.inv(radj);
				const h = bits2int_modN(abytes(messageHash, void 0, "msgHash"));
				const u1 = Fn.create(-h * ir);
				const u2 = Fn.create(s * ir);
				const Q = Point.BASE.mulAddUnsafe(u1, R, u2);
				if (Q.is0()) throw new Error("invalid recovery: point at infinify");
				Q.assertValidity();
				return Q;
			}
			hasHighS() {
				return isBiggerThanHalfOrder(this.s);
			}
			toBytes(format = defaultSigOpts.format) {
				validateSigFormat(format);
				if (format === "der") return hexToBytes(DER.hexFromSig(this));
				const { r, s } = this;
				const rb = Fn.toBytes(r);
				const sb = Fn.toBytes(s);
				if (format === "recovered") {
					assertRecoverableCurve();
					return concatBytes(Uint8Array.of(this.assertRecovery()), rb, sb);
				}
				return concatBytes(rb, sb);
			}
			toHex(format) {
				return bytesToHex(this.toBytes(format));
			}
		}
		Object.freeze(Signature.prototype);
		Object.freeze(Signature);
		const bits2int = opts.bits2int === void 0 ? function bits2int_def(bytes) {
			if (bytes.length > 8192) throw new Error("input is too large");
			const num = bytesToNumberBE(bytes);
			const delta = bytes.length * 8 - fnBits;
			return delta > 0 ? num >> BigInt(delta) : num;
		} : opts.bits2int;
		const bits2int_modN = opts.bits2int_modN === void 0 ? function bits2int_modN_def(bytes) {
			return Fn.create(bits2int(bytes));
		} : opts.bits2int_modN;
		const ORDER_MASK = bitMask(fnBits);
		/** Converts to bytes. Checks if num in `[0..ORDER_MASK-1]` e.g.: `[0..2^256-1]`. */
		function int2octets(num) {
			aInRange("num < 2^" + fnBits, num, _0n, ORDER_MASK);
			return Fn.toBytes(num);
		}
		function validateMsgAndHash(message, prehash) {
			abytes(message, void 0, "message");
			return prehash ? abytes(hash_(message), void 0, "prehashed message") : message;
		}
		/**
		* Steps A, D of RFC6979 3.2.
		* Creates RFC6979 seed; converts msg/privKey to numbers.
		* Used only in sign, not in verify.
		*
		* Warning: we cannot assume here that message has same amount of bytes as curve order,
		* this will be invalid at least for P521. Also it can be bigger for P224 + SHA256.
		*/
		function prepSig(message, secretKey, opts) {
			const { lowS, prehash, extraEntropy } = validateSigOpts(opts, defaultSigOpts);
			message = validateMsgAndHash(message, prehash);
			const h1int = bits2int_modN(message);
			const d = Fn.fromBytes(secretKey);
			if (!Fn.isValidNot0(d)) throw new Error("invalid private key");
			const seedArgs = [int2octets(d), int2octets(h1int)];
			if (extraEntropy != null && extraEntropy !== false) {
				const e = extraEntropy === true ? randomBytes$3(lengths.secretKey) : extraEntropy;
				seedArgs.push(abytes(e, void 0, "extraEntropy"));
			}
			const seed = concatBytes(...seedArgs);
			const m = h1int;
			function k2sig(kBytes) {
				const k = bits2int(kBytes);
				if (!Fn.isValidNot0(k)) return;
				const q = Point.BASE.multiply(k).toAffine();
				const r = Fn.create(q.x);
				if (r === _0n) return;
				let s;
				if (csprng !== void 0) {
					const b = bytesToNumberBE(mapHashToField(csprng(blindLength), CURVE_ORDER));
					const ibk = Fn.inv(Fn.mul(b, k));
					const bm = Fn.mul(b, m);
					const bd = Fn.mul(b, d);
					s = Fn.create(ibk * Fn.create(bm + bd * r));
				} else {
					const ik = invertCt(k, CURVE_ORDER);
					s = Fn.create(ik * Fn.create(m + r * d));
				}
				if (s === _0n) return;
				let recovery = getRecoveryBit(q.x, q.y, r);
				let normS = s;
				if (lowS && isBiggerThanHalfOrder(s)) {
					normS = Fn.neg(s);
					recovery ^= 1;
				}
				return new Signature(r, normS, hasLargeRecoveryLifts ? void 0 : recovery);
			}
			return {
				seed,
				k2sig
			};
		}
		/**
		* Signs a message or message hash with a secret key.
		* With the default `prehash: true`, raw message bytes are hashed internally;
		* only `{ prehash: false }` expects a caller-supplied digest.
		*
		* ```
		* sign(m, d) where
		*   k = rfc6979_hmac_drbg(m, d)
		*   (x, y) = G × k
		*   r = x mod n
		*   s = (m + dr) / k mod n
		* ```
		*/
		function sign(message, secretKey, opts = {}) {
			const { seed, k2sig } = prepSig(message, secretKey, opts);
			return createHmacDrbg(hash_.outputLen, Fn.BYTES, hmac$1)(seed, k2sig).toBytes(opts.format);
		}
		/**
		* Verifies a signature against message and public key.
		* Rejects lowS signatures by default: see {@link ECDSAVerifyOpts}.
		* Implements section 4.1.4 from https://www.secg.org/sec1-v2.pdf:
		*
		* ```
		* verify(r, s, h, P) where
		*   u1 = hs^-1 mod n
		*   u2 = rs^-1 mod n
		*   R = u1⋅G + u2⋅P
		*   mod(R.x, n) == r
		* ```
		*/
		function verify(signature, message, publicKey, opts = {}) {
			const { lowS, prehash, format } = validateSigOpts(opts, defaultSigOpts);
			publicKey = abytes(publicKey, void 0, "publicKey");
			message = validateMsgAndHash(message, prehash);
			if (!isBytes(signature)) {
				const end = signature instanceof Signature ? ", use sig.toBytes()" : "";
				throw new Error("verify expects Uint8Array signature" + end);
			}
			validateSigLength(signature, format);
			try {
				const sig = Signature.fromBytes(signature, format);
				const P = Point.fromBytes(publicKey);
				if (P.is0()) return false;
				if (lowS && sig.hasHighS()) return false;
				const { r, s } = sig;
				const h = bits2int_modN(message);
				const is = Fn.inv(s);
				const u1 = Fn.create(h * is);
				const u2 = Fn.create(r * is);
				const R = Point.BASE.mulAddUnsafe(u1, P, u2);
				if (R.is0()) return false;
				const q = R.toAffine();
				if (Fn.create(q.x) !== r) return false;
				if (format === "recovered" && sig.recovery !== getRecoveryBit(q.x, q.y, r)) return false;
				return true;
			} catch (e) {
				return false;
			}
		}
		function recoverPublicKey(signature, message, opts = {}) {
			const { prehash } = validateSigOpts(opts, defaultSigOpts);
			message = validateMsgAndHash(message, prehash);
			return Signature.fromBytes(signature, "recovered").recoverPublicKey(message).toBytes();
		}
		return Object.freeze({
			keygen,
			getPublicKey,
			getSharedSecret,
			utils,
			lengths,
			Point,
			sign,
			verify,
			recoverPublicKey,
			Signature,
			hash: hash_
		});
	}
	// node_modules/@noble/curves/secp256k1.js
	/**
	* SECG secp256k1. See [pdf](https://www.secg.org/sec2-v2.pdf).
	*
	* Belongs to Koblitz curves: it has efficiently-computable GLV endomorphism ψ,
	* check out {@link EndomorphismOpts}. Seems to be rigid (not backdoored).
	* @module
	*/
	/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
	const secp256k1_CURVE = {
		p: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
		n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
		h: BigInt(1),
		a: BigInt(0),
		b: BigInt(7),
		Gx: BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),
		Gy: BigInt("0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8")
	};
	const secp256k1_ENDO = {
		beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
		basises: [[BigInt("0x3086d221a7d46bcde86c90e49284eb15"), -BigInt("0xe4437ed6010e88286f547fa90abfe4c3")], [BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), BigInt("0x3086d221a7d46bcde86c90e49284eb15")]]
	};
	const _2n = /* @__PURE__ */ BigInt(2);
	/**
	* √n = n^((p+1)/4) for fields p = 3 mod 4. We unwrap the loop and multiply bit-by-bit.
	* (P+1n/4n).toString(2) would produce bits [223x 1, 0, 22x 1, 4x 0, 11, 00]
	*/
	function sqrtMod(y) {
		const P = secp256k1_CURVE.p;
		const _3n = BigInt(3), _6n = BigInt(6), _11n = BigInt(11), _22n = BigInt(22);
		const _23n = BigInt(23), _44n = BigInt(44), _88n = BigInt(88);
		const b2 = y * y * y % P;
		const b3 = b2 * b2 * y % P;
		const b11 = pow2(pow2(pow2(b3, _3n, P) * b3 % P, _3n, P) * b3 % P, _2n, P) * b2 % P;
		const b22 = pow2(b11, _11n, P) * b11 % P;
		const b44 = pow2(b22, _22n, P) * b22 % P;
		const b88 = pow2(b44, _44n, P) * b44 % P;
		const root = pow2(pow2(pow2(pow2(pow2(pow2(b88, _88n, P) * b88 % P, _44n, P) * b44 % P, _3n, P) * b3 % P, _23n, P) * b22 % P, _6n, P) * b2 % P, _2n, P);
		if (!Fpk1.eql(Fpk1.sqr(root), y)) throw new Error("Cannot find square root");
		return root;
	}
	const Fpk1 = /* @__PURE__ */ Field(secp256k1_CURVE.p, { sqrt: sqrtMod });
	/**
	* secp256k1 curve: ECDSA and ECDH methods.
	*
	* Uses sha256 to hash messages. To use a different hash,
	* pass `{ prehash: false }` to sign / verify.
	*
	* @example
	* Generate one secp256k1 keypair, sign a message, and verify it.
	*
	* ```js
	* import { secp256k1 } from '@noble/curves/secp256k1.js';
	* const { secretKey, publicKey } = secp256k1.keygen();
	* // const publicKey = secp256k1.getPublicKey(secretKey);
	* const msg = new TextEncoder().encode('hello noble');
	* const sig = secp256k1.sign(msg, secretKey);
	* const isValid = secp256k1.verify(sig, msg, publicKey);
	* // const sigKeccak = secp256k1.sign(keccak256(msg), secretKey, { prehash: false });
	* ```
	*/
	const secp256k1 = /* @__PURE__ */ ecdsa(/* @__PURE__ */ weierstrass(secp256k1_CURVE, {
		Fp: Fpk1,
		endo: secp256k1_ENDO
	}), sha256);
	// src/crypto/bitcoinAddressCodec.ts
	const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
	const BASE58_LOOKUP = (/* @__PURE__ */ new Int8Array(128)).fill(-1);
	for (let i = 0; i < 58; i++) BASE58_LOOKUP[BASE58_ALPHABET.charCodeAt(i)] = i;
	const CURVE_ORDER = secp256k1.Point.CURVE().n;
	const GENERATOR = secp256k1.Point.BASE;
	function isValidPrivateScalar(key) {
		return key > 0n && key < CURVE_ORDER;
	}
	// src/crypto/fastBatchEngine.ts
	const SECP256K1_P = 115792089237316195423570985008687907853269984665640564039457584007908834671663n;
	const BATCH_AFFINE_SIZE = 2048;
	const SHA256_K = new Int32Array([
		0x428a2f98,
		0x71374491,
		0xb5c0fbcf,
		0xe9b5dba5,
		961987163,
		0x59f111f1,
		0x923f82a4,
		0xab1c5ed5,
		0xd807aa98,
		310598401,
		607225278,
		0x550c7dc3,
		0x72be5d74,
		0x80deb1fe,
		0x9bdc06a7,
		0xc19bf174,
		0xe49b69c1,
		0xefbe4786,
		0xfc19dc6,
		604807628,
		770255983,
		0x4a7484aa,
		0x5cb0a9dc,
		0x76f988da,
		0x983e5152,
		0xa831c66d,
		0xb00327c8,
		0xbf597fc7,
		0xc6e00bf3,
		0xd5a79147,
		0x6ca6351,
		338241895,
		666307205,
		773529912,
		0x4d2c6dfc,
		0x53380d13,
		0x650a7354,
		0x766a0abb,
		0x81c2c92e,
		0x92722c85,
		0xa2bfe8a1,
		0xa81a664b,
		0xc24b8b70,
		0xc76c51a3,
		0xd192e819,
		0xd6990624,
		0xf40e3585,
		275423344,
		430227734,
		506948616,
		659060556,
		883997877,
		958139571,
		0x4ed8aa4a,
		0x5b9cca4f,
		0x682e6ff3,
		0x748f82ee,
		0x78a5636f,
		0x84c87814,
		0x8cc70208,
		0x90befffa,
		0xa4506ceb,
		0xbef9a3f7,
		0xc67178f2
	]);
	const RMD_R1 = new Uint8Array([
		0,
		1,
		2,
		3,
		4,
		5,
		6,
		7,
		8,
		9,
		10,
		11,
		12,
		13,
		14,
		15,
		7,
		4,
		13,
		1,
		10,
		6,
		15,
		3,
		12,
		0,
		9,
		5,
		2,
		14,
		11,
		8,
		3,
		10,
		14,
		4,
		9,
		15,
		8,
		1,
		2,
		7,
		0,
		6,
		13,
		11,
		5,
		12,
		1,
		9,
		11,
		10,
		0,
		8,
		12,
		4,
		13,
		3,
		7,
		15,
		14,
		5,
		6,
		2,
		4,
		0,
		5,
		9,
		7,
		12,
		2,
		10,
		14,
		1,
		3,
		8,
		11,
		6,
		15,
		13
	]);
	const RMD_R2 = new Uint8Array([
		5,
		14,
		7,
		0,
		9,
		2,
		11,
		4,
		13,
		6,
		15,
		8,
		1,
		10,
		3,
		12,
		6,
		11,
		3,
		7,
		0,
		13,
		5,
		10,
		14,
		15,
		8,
		12,
		4,
		9,
		1,
		2,
		15,
		5,
		1,
		3,
		7,
		14,
		6,
		9,
		11,
		8,
		12,
		2,
		10,
		0,
		4,
		13,
		8,
		6,
		4,
		1,
		3,
		11,
		15,
		0,
		5,
		12,
		2,
		13,
		9,
		7,
		10,
		14,
		12,
		15,
		10,
		4,
		1,
		5,
		8,
		7,
		6,
		2,
		13,
		14,
		0,
		3,
		9,
		11
	]);
	const RMD_S1 = new Uint8Array([
		11,
		14,
		15,
		12,
		5,
		8,
		7,
		9,
		11,
		13,
		14,
		15,
		6,
		7,
		9,
		8,
		7,
		6,
		8,
		13,
		11,
		9,
		7,
		15,
		7,
		12,
		15,
		9,
		11,
		7,
		13,
		12,
		11,
		13,
		6,
		7,
		14,
		9,
		13,
		15,
		14,
		8,
		13,
		6,
		5,
		12,
		7,
		5,
		11,
		12,
		14,
		15,
		14,
		15,
		9,
		8,
		9,
		14,
		5,
		6,
		8,
		6,
		5,
		12,
		9,
		15,
		5,
		11,
		6,
		8,
		13,
		12,
		5,
		12,
		13,
		14,
		11,
		8,
		5,
		6
	]);
	const RMD_S2 = new Uint8Array([
		8,
		9,
		9,
		11,
		13,
		15,
		15,
		5,
		7,
		7,
		8,
		11,
		14,
		14,
		12,
		6,
		9,
		13,
		15,
		7,
		12,
		8,
		9,
		11,
		7,
		7,
		12,
		7,
		6,
		15,
		13,
		11,
		9,
		7,
		15,
		11,
		8,
		6,
		6,
		14,
		12,
		13,
		5,
		14,
		13,
		13,
		7,
		5,
		15,
		5,
		8,
		11,
		14,
		14,
		6,
		14,
		6,
		9,
		12,
		9,
		12,
		5,
		15,
		8,
		8,
		5,
		12,
		9,
		12,
		5,
		14,
		6,
		8,
		13,
		6,
		5,
		15,
		13,
		11,
		11
	]);
	function rotl32(x, n) {
		return x << n | x >>> 32 - n;
	}
	function swap32(x) {
		return (x & 255) << 24 | (x & 65280) << 8 | x >>> 8 & 65280 | x >>> 24 & 255;
	}
	/**
	* Converts a 20-byte hash160 Uint8Array into 5 little-endian Int32 words
	* matching the output of fastHash160IntoWords.
	*/
	function targetHash160ToWords(hash20) {
		if (hash20.length !== 20) throw new Error("Target hash160 must be 20 bytes");
		const words = /* @__PURE__ */ new Int32Array(5);
		for (let i = 0; i < 5; i++) {
			const o = i * 4;
			words[i] = hash20[o] | hash20[o + 1] << 8 | hash20[o + 2] << 16 | hash20[o + 3] << 24;
		}
		return words;
	}
	/**
	* Zero-allocation single-block SHA-256 + single-block RIPEMD-160 over a compressed
	* secp256k1 point (x, y). Writes 5 little-endian Int32 words into out5Words.
	*/
	var FastHash160Scratch = class {
		constructor() {
			this.shaW = /* @__PURE__ */ new Int32Array(64);
			this.rmdM = /* @__PURE__ */ new Int32Array(16);
			this.shaW[9] = 0;
			this.shaW[10] = 0;
			this.shaW[11] = 0;
			this.shaW[12] = 0;
			this.shaW[13] = 0;
			this.shaW[14] = 0;
			this.shaW[15] = 264;
			this.rmdM[8] = 128;
			this.rmdM[9] = 0;
			this.rmdM[10] = 0;
			this.rmdM[11] = 0;
			this.rmdM[12] = 0;
			this.rmdM[13] = 0;
			this.rmdM[14] = 256;
			this.rmdM[15] = 0;
		}
		computeHash160Words(x, y, out5Words) {
			const w = this.shaW;
			const prefix = (y & 1n) === 0n ? 2 : 3;
			const x0 = Number(x >> 232n & 16777215n);
			w[0] = prefix << 24 | x0;
			w[1] = Number(x >> 200n & 4294967295n) | 0;
			w[2] = Number(x >> 168n & 4294967295n) | 0;
			w[3] = Number(x >> 136n & 4294967295n) | 0;
			w[4] = Number(x >> 104n & 4294967295n) | 0;
			w[5] = Number(x >> 72n & 4294967295n) | 0;
			w[6] = Number(x >> 40n & 4294967295n) | 0;
			w[7] = Number(x >> 8n & 4294967295n) | 0;
			w[8] = Number(x & 255n) << 24 | 8388608;
			for (let i = 16; i < 64; i++) {
				const s0w = w[i - 15];
				const s0 = (s0w >>> 7 | s0w << 25) ^ (s0w >>> 18 | s0w << 14) ^ s0w >>> 3;
				const s1w = w[i - 2];
				const s1 = (s1w >>> 17 | s1w << 15) ^ (s1w >>> 19 | s1w << 13) ^ s1w >>> 10;
				w[i] = w[i - 16] + s0 + w[i - 7] + s1 | 0;
			}
			let a = 0x6a09e667;
			let b = -0x4498517b;
			let c = 0x3c6ef372;
			let d = -0x5ab00ac6;
			let e = 0x510e527f;
			let f = -0x64fa9774;
			let g = 528734635;
			let h = 0x5be0cd19;
			for (let i = 0; i < 64; i++) {
				const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
				const ch = e & f ^ ~e & g;
				const temp1 = h + S1 + ch + SHA256_K[i] + w[i] | 0;
				const temp2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
				h = g;
				g = f;
				f = e;
				e = d + temp1 | 0;
				d = c;
				c = b;
				b = a;
				a = temp1 + temp2 | 0;
			}
			const m = this.rmdM;
			m[0] = swap32(0x6a09e667 + a | 0);
			m[1] = swap32(0xbb67ae85 + b | 0);
			m[2] = swap32(0x3c6ef372 + c | 0);
			m[3] = swap32(0xa54ff53a + d | 0);
			m[4] = swap32(0x510e527f + e | 0);
			m[5] = swap32(0x9b05688c + f | 0);
			m[6] = swap32(528734635 + g | 0);
			m[7] = swap32(0x5be0cd19 + h | 0);
			let al = 0x67452301;
			let bl = -271733879;
			let cl = -0x67452302;
			let dl = 271733878;
			let el = -0x3c2d1e10;
			let ar = al;
			let br = bl;
			let cr = cl;
			let dr = dl;
			let er = el;
			for (let j = 0; j < 80; j++) {
				let fl;
				let kl;
				let fr;
				let kr;
				if (j < 16) {
					fl = bl ^ cl ^ dl;
					kl = 0;
					fr = br ^ (cr | ~dr);
					kr = 0x50a28be6;
				} else if (j < 32) {
					fl = bl & cl | ~bl & dl;
					kl = 0x5a827999;
					fr = br & dr | cr & ~dr;
					kr = 0x5c4dd124;
				} else if (j < 48) {
					fl = (bl | ~cl) ^ dl;
					kl = 0x6ed9eba1;
					fr = (br | ~cr) ^ dr;
					kr = 0x6d703ef3;
				} else if (j < 64) {
					fl = bl & dl | cl & ~dl;
					kl = 0x8f1bbcdc;
					fr = br & cr | ~br & dr;
					kr = 0x7a6d76e9;
				} else {
					fl = bl ^ (cl | ~dl);
					kl = 0xa953fd4e;
					fr = br ^ cr ^ dr;
					kr = 0;
				}
				const tl = rotl32(al + fl + m[RMD_R1[j]] + kl | 0, RMD_S1[j]) + el | 0;
				al = el;
				el = dl;
				dl = rotl32(cl, 10);
				cl = bl;
				bl = tl;
				const tr = rotl32(ar + fr + m[RMD_R2[j]] + kr | 0, RMD_S2[j]) + er | 0;
				ar = er;
				er = dr;
				dr = rotl32(cr, 10);
				cr = br;
				br = tr;
			}
			const t = 0xefcdab89 + cl + dr | 0;
			out5Words[1] = 0x98badcfe + dl + er | 0;
			out5Words[2] = 271733878 + el + ar | 0;
			out5Words[3] = 0xc3d2e1f0 + al + br | 0;
			out5Words[4] = 0x67452301 + bl + cr | 0;
			out5Words[0] = t;
		}
	};
	function modP(x) {
		const r = x % SECP256K1_P;
		return r < 0n ? r + SECP256K1_P : r;
	}
	/**
	* Modular multiplicative inverse modulo SECP256K1_P using Extended Euclidean Algorithm.
	*/
	function modInvP(a) {
		let u = modP(a);
		if (u === 0n) throw new Error("Zero has no modular inverse");
		let v = SECP256K1_P;
		let x1 = 1n;
		let x2 = 0n;
		while (u !== 1n) {
			const q = v / u;
			const r = v - q * u;
			const x = x2 - q * x1;
			v = u;
			u = r;
			x2 = x1;
			x1 = x;
		}
		return modP(x1);
	}
	/**
	* Montgomery Batch Affine EC Point Stepper:
	* Holds `batchSize` contiguous affine points P_i = (baseKey + i) * G and advances
	* ALL `activeCount` points by +stride*G using ONLY ONE modular inverse per batch.
	*/
	var BatchAffineCursor = class {
		constructor(batchSize = BATCH_AFFINE_SIZE) {
			this.batchSize = batchSize;
			this.xs = new Array(batchSize);
			this.ys = new Array(batchSize);
			this.dx = new Array(batchSize);
			this.prefix = new Array(batchSize);
			this.zeroMask = new Uint8Array(batchSize);
			this.offX = new Array(batchSize);
			this.offY = new Array(batchSize);
			let pt = GENERATOR;
			for (let i = 1; i < batchSize; i++) {
				const aff = pt.toAffine();
				this.offX[i] = aff.x;
				this.offY[i] = aff.y;
				pt = pt.add(GENERATOR);
			}
			const strideAffine = pt.toAffine();
			this.strideX = strideAffine.x;
			this.strideY = strideAffine.y;
		}
		initAt(startKey, activeCount) {
			if (!isValidPrivateScalar(startKey)) throw new Error("Start scalar out of range");
			const n = Math.min(this.batchSize, activeCount);
			if (n <= 0) return;
			const p0 = GENERATOR.multiply(startKey).toAffine();
			const x0 = p0.x;
			const y0 = p0.y;
			this.xs[0] = x0;
			this.ys[0] = y0;
			if (n === 1) return;
			const offX = this.offX;
			const offY = this.offY;
			const dx = this.dx;
			const pref = this.prefix;
			const zeroMask = this.zeroMask;
			let hasEdgeCase = false;
			let running = 1n;
			for (let i = 1; i < n; i++) {
				let diff = offX[i] - x0;
				if (diff < 0n) diff += SECP256K1_P;
				if (diff === 0n) {
					zeroMask[i] = 1;
					hasEdgeCase = true;
					dx[i] = 1n;
				} else {
					zeroMask[i] = 0;
					dx[i] = diff;
				}
				running = running * dx[i] % SECP256K1_P;
				pref[i] = running;
			}
			let inv = modInvP(pref[n - 1]);
			for (let i = n - 1; i >= 1; i--) {
				const invDx = i > 1 ? inv * pref[i - 1] % SECP256K1_P : inv;
				inv = inv * dx[i] % SECP256K1_P;
				if (hasEdgeCase && zeroMask[i] === 1) {
					const aff = GENERATOR.multiply(startKey + BigInt(i)).toAffine();
					this.xs[i] = aff.x;
					this.ys[i] = aff.y;
					continue;
				}
				const ox = offX[i];
				let dy = offY[i] - y0;
				if (dy < 0n) dy += SECP256K1_P;
				const lambda = dy * invDx % SECP256K1_P;
				let x3 = (lambda * lambda - x0 - ox) % SECP256K1_P;
				if (x3 < 0n) x3 += SECP256K1_P;
				let y3 = (lambda * (x0 - x3) - y0) % SECP256K1_P;
				if (y3 < 0n) y3 += SECP256K1_P;
				this.xs[i] = x3;
				this.ys[i] = y3;
			}
		}
		/**
		* Advances all `activeCount` affine points by +batchSize*G using 1 modular inverse.
		* `nextBaseKey` is used strictly as a rare fallback if deltaX == 0 (at most once per 2^256).
		*/
		stepBatch(activeCount, nextBaseKey) {
			const n = Math.min(this.batchSize, activeCount);
			if (n <= 0) return;
			const sx = this.strideX;
			const sy = this.strideY;
			const xs = this.xs;
			const ys = this.ys;
			const dx = this.dx;
			const pref = this.prefix;
			const zeroMask = this.zeroMask;
			let hasEdgeCase = false;
			let running = 1n;
			for (let i = 0; i < n; i++) {
				let diff = sx - xs[i];
				if (diff < 0n) diff += SECP256K1_P;
				if (diff === 0n) {
					zeroMask[i] = 1;
					hasEdgeCase = true;
					dx[i] = 1n;
				} else {
					zeroMask[i] = 0;
					dx[i] = diff;
				}
				running = running * dx[i] % SECP256K1_P;
				pref[i] = running;
			}
			let inv = modInvP(pref[n - 1]);
			for (let i = n - 1; i >= 0; i--) {
				const invDx = i > 0 ? inv * pref[i - 1] % SECP256K1_P : inv;
				inv = inv * dx[i] % SECP256K1_P;
				if (hasEdgeCase && zeroMask[i] === 1) {
					const aff = GENERATOR.multiply(nextBaseKey + BigInt(i)).toAffine();
					xs[i] = aff.x;
					ys[i] = aff.y;
					continue;
				}
				const xi = xs[i];
				const yi = ys[i];
				let dy = sy - yi;
				if (dy < 0n) dy += SECP256K1_P;
				const lambda = dy * invDx % SECP256K1_P;
				let x3 = (lambda * lambda - xi - sx) % SECP256K1_P;
				if (x3 < 0n) x3 += SECP256K1_P;
				let y3 = (lambda * (xi - x3) - yi) % SECP256K1_P;
				if (y3 < 0n) y3 += SECP256K1_P;
				xs[i] = x3;
				ys[i] = y3;
			}
		}
	};
	/**
	* Generates an unbiased cryptographically random scalar inside [startKey, endKey].
	*/
	function randomScalarInRange(startKey, endKey, fillRandomBytes) {
		if (endKey <= startKey) return startKey;
		const span = endKey - startKey + 1n;
		const bitLen = span.toString(2).length;
		const byteLen = Math.ceil(bitLen / 8);
		const topBits = bitLen % 8;
		const topMask = topBits === 0 ? 255 : (1 << topBits) - 1;
		const buf = new Uint8Array(new ArrayBuffer(byteLen));
		const fill = fillRandomBytes ?? ((target) => {
			globalThis.crypto.getRandomValues(target);
		});
		while (true) {
			fill(buf);
			buf[0] &= topMask;
			let candidate = 0n;
			for (let i = 0; i < byteLen; i++) candidate = candidate << 8n | BigInt(buf[i]);
			if (candidate < span) return startKey + candidate;
		}
	}
	// src/crypto/feistelPermutation.ts
	const PERMUTED_BLOCK_SIZE = 16384n;
	function choosePermutationBlockSize(totalKeys) {
		if (totalKeys <= 1024n) return 1n;
		if (totalKeys <= 65536n) return 64n;
		return PERMUTED_BLOCK_SIZE;
	}
	function computeTotalBlocks(totalKeys, blockSize) {
		return (totalKeys + blockSize - 1n) / blockSize;
	}
	const MASK_64 = (1n << 64n) - 1n;
	function mixFeistelRound(right, round, seed, halfMask) {
		let z = (right ^ seed ^ round * 11400714819323198485n) & MASK_64;
		z = (z ^ z >> 30n) * 13787848793156543929n & MASK_64;
		z = (z ^ z >> 27n) * 10723151780598845931n & MASK_64;
		z = (z ^ z >> 31n) & MASK_64;
		return (z ^ z >> 17n ^ z >> 33n) & halfMask;
	}
	/**
	* 4-round balanced Feistel bijection with cycle-walking over [0, domainSize - 1].
	* Guaranteed 1-to-1 permutation for any domainSize >= 1n with zero collisions or duplicates.
	*/
	function permuteIndex(index, domainSize, seed) {
		if (domainSize <= 1n) return 0n;
		if (index < 0n || index >= domainSize) throw new RangeError("Permutation index out of bounds");
		const bits = (domainSize - 1n).toString(2).length;
		const halfBits = BigInt(Math.max(1, Math.ceil(bits / 2)));
		const halfMask = (1n << halfBits) - 1n;
		let val = index;
		do {
			let left = val >> halfBits & halfMask;
			let right = val & halfMask;
			for (let r = 0n; r < 4n; r++) {
				const f = mixFeistelRound(right, r, seed, halfMask);
				const nextRight = left ^ f;
				left = right;
				right = nextRight;
			}
			val = left << halfBits | right;
		} while (val >= domainSize);
		return val;
	}
	function getPermutedBlockBounds(startKey, endKey, blockSize, totalBlocks, logicalIndex, seed) {
		const permutedIndex = permuteIndex(logicalIndex, totalBlocks, seed);
		const blockStart = startKey + permutedIndex * blockSize;
		const rawEnd = blockStart + blockSize - 1n;
		return {
			logicalIndex,
			permutedIndex,
			blockStart,
			blockEnd: rawEnd > endKey ? endKey : rawEnd
		};
	}
	// src/workers/scanWorker.ts
	const REPORT_BATCH_THRESHOLD = 16384;
	const LARGE_RANDOM_BURST = 16384;
	const SMALL_RANDOM_BURST = 64;
	let stopRequested = false;
	const yieldChannel = typeof MessageChannel !== "undefined" ? new MessageChannel() : null;
	function yieldZeroClamp() {
		if (!yieldChannel) return new Promise((resolve) => setTimeout(resolve, 0));
		return new Promise((resolve) => {
			yieldChannel.port1.onmessage = () => resolve();
			yieldChannel.port2.postMessage(null);
		});
	}
	async function cooperativeYield(yieldMillis) {
		if (yieldMillis <= 0) await yieldZeroClamp();
		else await new Promise((resolve) => setTimeout(resolve, yieldMillis));
	}
	self.onmessage = (event) => {
		const msg = event.data;
		if (msg.type === "STOP") {
			stopRequested = true;
			return;
		}
		if (msg.type === "START") {
			stopRequested = false;
			runSlice(msg);
		}
	};
	async function runSlice(msg) {
		try {
			const startKey = BigInt(`0x${msg.startHex}`);
			const endKey = BigInt(`0x${msg.endHex}`);
			const targetWords = targetHash160ToWords(msg.targetHash160);
			const t0 = targetWords[0];
			const t1 = targetWords[1];
			const t2 = targetWords[2];
			const t3 = targetWords[3];
			const t4 = targetWords[4];
			const cursor = new BatchAffineCursor(BATCH_AFFINE_SIZE);
			const scratch = new FastHash160Scratch();
			const candWords = /* @__PURE__ */ new Int32Array(5);
			let pendingProgress = 0;
			let totalBatches = 0;
			let lastYieldTime = performance.now();
			let lastKey = startKey;
			let completedLogicalBlockHex = msg.logicalBlockStartHex;
			const maybeYield = async () => {
				if (msg.yieldEveryBatches > 0 && totalBatches % msg.yieldEveryBatches === 0) {
					await cooperativeYield(msg.yieldMillis);
					lastYieldTime = performance.now();
					return;
				}
				if (performance.now() - lastYieldTime >= 80) {
					await yieldZeroClamp();
					lastYieldTime = performance.now();
				}
			};
			const scanWindow = async (windowStart, windowEnd, announceAnchor) => {
				const remFirst = windowEnd - windowStart + 1n;
				let activeCount = remFirst < BigInt(2048) ? Number(remFirst) : BATCH_AFFINE_SIZE;
				cursor.initAt(windowStart, activeCount);
				const anchorHex = windowStart.toString(16);
				let isFirstReportForAnchor = announceAnchor;
				let baseKey = windowStart;
				while (!stopRequested && baseKey <= windowEnd) {
					const xs = cursor.xs;
					const ys = cursor.ys;
					for (let i = 0; i < activeCount; i++) {
						scratch.computeHash160Words(xs[i], ys[i], candWords);
						if (candWords[0] === t0 && candWords[1] === t1 && candWords[2] === t2 && candWords[3] === t3 && candWords[4] === t4) {
							const matchedKey = baseKey + BigInt(i);
							lastKey = matchedKey;
							pendingProgress += i + 1;
							return matchedKey;
						}
					}
					lastKey = baseKey + BigInt(activeCount - 1);
					pendingProgress += activeCount;
					totalBatches++;
					if (pendingProgress >= REPORT_BATCH_THRESHOLD || isFirstReportForAnchor) {
						const progressMsg = {
							type: "PROGRESS",
							workerIndex: msg.workerIndex,
							deltaChecked: pendingProgress,
							currentHex: lastKey.toString(16),
							anchorHex,
							isNewAnchor: isFirstReportForAnchor,
							completedLogicalBlockHex
						};
						self.postMessage(progressMsg);
						pendingProgress = 0;
						isFirstReportForAnchor = false;
						await maybeYield();
					} else if (msg.yieldEveryBatches === 1 || performance.now() - lastYieldTime >= 80) await maybeYield();
					const nextBase = baseKey + BigInt(activeCount);
					if (nextBase > windowEnd) break;
					const rem = windowEnd - nextBase + 1n;
					activeCount = rem < BigInt(2048) ? Number(rem) : BATCH_AFFINE_SIZE;
					cursor.stepBatch(activeCount, nextBase);
					baseKey = nextBase;
				}
				return null;
			};
			if (msg.strategy === "ZERO_OVERLAP") {
				const totalKeys = endKey - startKey + 1n;
				const blockSize = choosePermutationBlockSize(totalKeys);
				const totalBlocks = computeTotalBlocks(totalKeys, blockSize);
				const seed = BigInt(`0x${msg.permutationSeedHex || "0123456789abcdef"}`);
				let logicalIdx = msg.logicalBlockStartHex ? BigInt(`0x${msg.logicalBlockStartHex}`) : BigInt(msg.workerIndex);
				const step = msg.logicalBlockStepHex ? BigInt(`0x${msg.logicalBlockStepHex}`) : 1n;
				completedLogicalBlockHex = logicalIdx.toString(16);
				while (!stopRequested && logicalIdx < totalBlocks) {
					const bounds = getPermutedBlockBounds(startKey, endKey, blockSize, totalBlocks, logicalIdx, seed);
					const match = await scanWindow(bounds.blockStart, bounds.blockEnd, true);
					if (match !== null) {
						const out = {
							type: "MATCH",
							workerIndex: msg.workerIndex,
							privateKeyHex: match.toString(16).padStart(64, "0"),
							deltaChecked: pendingProgress,
							currentHex: match.toString(16)
						};
						self.postMessage(out);
						return;
					}
					if (!stopRequested) {
						logicalIdx += step;
						completedLogicalBlockHex = logicalIdx.toString(16);
					}
				}
			} else if (msg.strategy === "RANDOM") {
				const span = endKey - startKey + 1n;
				const burstSize = span <= 256n ? 1n : span <= 8192n ? BigInt(SMALL_RANDOM_BURST) : BigInt(LARGE_RANDOM_BURST);
				while (!stopRequested) {
					const anchor = randomScalarInRange(startKey, endKey);
					const burstEnd = anchor + burstSize - 1n;
					const match = await scanWindow(anchor, burstEnd > endKey ? endKey : burstEnd, true);
					if (match !== null) {
						const out = {
							type: "MATCH",
							workerIndex: msg.workerIndex,
							privateKeyHex: match.toString(16).padStart(64, "0"),
							deltaChecked: pendingProgress,
							currentHex: match.toString(16)
						};
						self.postMessage(out);
						return;
					}
				}
			} else {
				const match = await scanWindow(startKey, endKey, false);
				if (match !== null) {
					const out = {
						type: "MATCH",
						workerIndex: msg.workerIndex,
						privateKeyHex: match.toString(16).padStart(64, "0"),
						deltaChecked: pendingProgress,
						currentHex: match.toString(16)
					};
					self.postMessage(out);
					return;
				}
			}
			const doneMsg = {
				type: "DONE",
				workerIndex: msg.workerIndex,
				deltaChecked: pendingProgress,
				currentHex: lastKey.toString(16),
				completedLogicalBlockHex
			};
			self.postMessage(doneMsg);
		} catch (err) {
			const errMsg = {
				type: "ERROR",
				workerIndex: msg.workerIndex,
				message: err instanceof Error ? err.message : "Worker execution failure"
			};
			self.postMessage(errMsg);
		}
	}
})();
