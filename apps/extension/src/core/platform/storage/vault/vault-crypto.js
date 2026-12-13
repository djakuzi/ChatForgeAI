'use strict';

// Trusted-context primitives. The persistence layer owns consent, key storage and write budgets.
/**
 * @param {Crypto} [cryptoApi]
 * @returns {import('./type').VaultCrypto}
 */
function createVaultCrypto(cryptoApi = crypto) {
  const version = 2;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const subtle = cryptoApi.subtle;
  /** @param {number} length */
  const random = (length) => cryptoApi.getRandomValues(new Uint8Array(length));
  // Keep the existing canonical Base64 format, but avoid a per-byte string chain.
  // A multiple of three ensures no padding appears inside a concatenated encoding.
  const chunkSize = 24 * 1024;
  /** @param {Uint8Array | ArrayBuffer} input */
  const encode = (input) => {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += chunkSize)
      chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))));
    return chunks.join('');
  };
  /**
   * @param {unknown} value
   * @param {number} [length]
   */
  function decode(value, length) {
    if (typeof value !== 'string' || value.length % 4 !== 0) throw Error('Invalid vault encoding');
    const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
    const size = (value.length / 4) * 3 - padding;
    if (length !== undefined && size !== length) throw Error('Invalid vault encoding');
    const bytes = new Uint8Array(size);
    const encodedChunkSize = (chunkSize / 3) * 4;
    let position = 0;
    for (let offset = 0; offset < value.length; offset += encodedChunkSize) {
      const encoded = value.slice(offset, offset + encodedChunkSize);
      const binary = atob(encoded);
      if (btoa(binary) !== encoded || position + binary.length > size)
        throw Error('Invalid vault encoding');
      for (let index = 0; index < binary.length; index++)
        bytes[position++] = binary.charCodeAt(index);
    }
    if (position !== size) throw Error('Invalid vault encoding');
    return bytes;
  }
  /** @param {unknown} value */
  function label(value) {
    if (typeof value !== 'string' || !value || value.length > 1024)
      throw Error('Invalid vault label');
    return value;
  }
  /** @param {...string} fields */
  const aad = (...fields) =>
    encoder.encode(JSON.stringify(['auto-continue-vault', version, ...fields]));
  /**
   * @param {Uint8Array} iv
   * @param {Uint8Array} additionalData
   * @returns {AesGcmParams}
   */
  const gcm = (iv, additionalData) => ({ name: 'AES-GCM', iv, additionalData, tagLength: 128 });
  /**
   * @param {unknown} input
   * @param {'AES-GCM' | 'HMAC'} name
   * @param {KeyUsage[]} usages
   * @returns {input is CryptoKey}
   */
  function validKey(input, name, usages) {
    // Metadata is checked here; native Web Crypto also checks the actual key.
    const key = /** @type {CryptoKey | null | undefined} */ (input);
    const algorithm = /** @type {AesKeyAlgorithm | HmacKeyAlgorithm | undefined} */ (
      key?.algorithm
    );
    return Boolean(
      key?.type === 'secret' &&
      key.extractable === false &&
      algorithm?.name === name &&
      algorithm.length === 256 &&
      (name !== 'HMAC' ||
        /** @type {HmacKeyAlgorithm} */ (algorithm).hash?.name === 'SHA-256') &&
      Array.isArray(key.usages) &&
      key.usages.length === usages.length &&
      usages.every((usage) => key.usages.includes(usage)),
    );
  }
  /**
   * @param {string} vaultId
   * @param {CryptoKey} dataKey
   * @param {CryptoKey} indexKey
   * @returns {import('./type').VaultSession}
   */
  function sessionFor(vaultId, dataKey, indexKey) {
    return Object.freeze({
      async seal(store, id, value) {
        const context = aad('record', vaultId, label(store), label(id));
        const json = JSON.stringify(value);
        if (json === undefined) throw Error('Invalid vault value');
        const bytes = encoder.encode(json);
        const iv = random(12);
        try {
          const ciphertext = await subtle.encrypt(gcm(iv, context), dataKey, bytes);
          return { version, iv: encode(iv), ciphertext: encode(ciphertext) };
        } finally {
          bytes.fill(0);
        }
      },
      async open(store, id, input) {
        if (!input || typeof input !== 'object' || Array.isArray(input))
          throw Error('Unsupported vault record');
        const record = /** @type {Record<string, unknown>} */ (input);
        if (record.version !== version) throw Error('Unsupported vault record');
        const context = aad('record', vaultId, label(store), label(id));
        const bytes = new Uint8Array(
          await subtle.decrypt(
            gcm(decode(record.iv, 12), context),
            dataKey,
            decode(record.ciphertext),
          ),
        );
        try {
          return JSON.parse(decoder.decode(bytes));
        } finally {
          bytes.fill(0);
        }
      },
      async index(store, id) {
        return encode(
          await subtle.sign('HMAC', indexKey, aad('lookup', vaultId, label(store), label(id))),
        );
      },
    });
  }
  /** @param {unknown} input */
  async function restore(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('Unsupported vault keyset');
    const keyset = /** @type {Record<string, unknown>} */ (input);
    if (keyset.version !== version) throw Error('Unsupported vault keyset');
    const { vaultId, dataKey, indexKey, iv, check } = keyset;
    if (typeof vaultId !== 'string') throw Error('Invalid vault encoding');
    decode(vaultId, 16);
    if (
      !validKey(dataKey, 'AES-GCM', ['encrypt', 'decrypt']) ||
      !validKey(indexKey, 'HMAC', ['sign'])
    )
      throw Error('Invalid vault keys');
    const expected = encode(await subtle.sign('HMAC', indexKey, aad('key-pair', vaultId)));
    const actual = encode(
      await subtle.decrypt(
        gcm(decode(iv, 12), aad('key-check', vaultId)),
        dataKey,
        decode(check, 48),
      ),
    );
    if (actual !== expected) throw Error('Vault key pair mismatch');
    return sessionFor(vaultId, dataKey, indexKey);
  }
  return Object.freeze({
    async create() {
      const vaultId = encode(random(16));
      const dataKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
        'encrypt',
        'decrypt',
      ]);
      const indexKey = await subtle.generateKey(
        { name: 'HMAC', hash: 'SHA-256', length: 256 },
        false,
        ['sign'],
      );
      const iv = random(12);
      const proof = await subtle.sign('HMAC', indexKey, aad('key-pair', vaultId));
      const check = await subtle.encrypt(gcm(iv, aad('key-check', vaultId)), dataKey, proof);
      /** @type {import('./type').VaultKeyset} */
      const keyset = { version, vaultId, dataKey, indexKey, iv: encode(iv), check: encode(check) };
      return { keyset, session: await restore(keyset) };
    },
    restore,
  });
}
