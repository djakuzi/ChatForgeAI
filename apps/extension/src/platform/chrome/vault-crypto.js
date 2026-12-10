'use strict';

// Crypto primitives only. Persistence, consent, key lifetime and write budgets belong to the vault.
function createVaultCrypto(cryptoApi = crypto) {
  const version = 1;
  const iterations = 600000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const subtle = cryptoApi.subtle;
  const random = (length) => cryptoApi.getRandomValues(new Uint8Array(length));
  const encode = (bytes) => {
    let binary = '';
    for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
    return btoa(binary);
  };
  function decode(value, length) {
    if (typeof value !== 'string') throw Error('Invalid vault encoding');
    const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
    if ((length !== undefined && bytes.length !== length) || encode(bytes) !== value)
      throw Error('Invalid vault encoding');
    return bytes;
  }
  function label(value) {
    if (typeof value !== 'string' || !value || value.length > 1024)
      throw Error('Invalid vault label');
    return value;
  }
  async function wrappingKey(phrase, salt) {
    if (typeof phrase !== 'string' || !phrase || phrase.length > 1024)
      throw Error('Invalid vault passphrase');
    const bytes = encoder.encode(phrase);
    try {
      const base = await subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
      return await subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      );
    } finally {
      bytes.fill(0);
    }
  }
  const aad = (...fields) =>
    encoder.encode(JSON.stringify(['auto-continue-vault', version, ...fields]));
  const gcm = (iv, additionalData) => ({ name: 'AES-GCM', iv, additionalData, tagLength: 128 });
  async function derive(raw, vaultId) {
    const master = await subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
    const params = (purpose) => ({
      name: 'HKDF',
      hash: 'SHA-256',
      salt: decode(vaultId, 16),
      info: aad(purpose),
    });
    const dataKey = await subtle.deriveKey(
      params('data'),
      master,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    const indexKey = await subtle.deriveKey(
      params('index'),
      master,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign'],
    );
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
      async open(store, id, record) {
        if (record?.version !== version) throw Error('Unsupported vault record');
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
  function wrapContext(header) {
    return aad('wrap', header.vaultId, header.salt, header.iterations);
  }
  return Object.freeze({
    async create(phrase) {
      const raw = random(32);
      try {
        const salt = random(16);
        const iv = random(12);
        const header = {
          version,
          vaultId: encode(random(16)),
          iterations,
          salt: encode(salt),
          iv: encode(iv),
        };
        const key = await wrappingKey(phrase, salt);
        const wrapped = await subtle.encrypt(gcm(iv, wrapContext(header)), key, raw);
        return {
          header: { ...header, wrapped: encode(wrapped) },
          session: await derive(raw, header.vaultId),
        };
      } finally {
        raw.fill(0);
      }
    },
    async unlock(phrase, header) {
      if (header?.version !== version || header.iterations !== iterations)
        throw Error('Unsupported vault header');
      decode(header.vaultId, 16);
      const context = wrapContext(header);
      const vaultId = header.vaultId;
      const salt = decode(header.salt, 16);
      const iv = decode(header.iv, 12);
      const wrapped = decode(header.wrapped, 48);
      const key = await wrappingKey(phrase, salt);
      const raw = new Uint8Array(await subtle.decrypt(gcm(iv, context), key, wrapped));
      try {
        return await derive(raw, vaultId);
      } finally {
        raw.fill(0);
      }
    },
  });
}
