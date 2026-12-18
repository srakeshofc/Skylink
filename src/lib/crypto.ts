// Web Crypto API helpers for SHA-256 email hashing & ECDH P-256 + AES-GCM-256 E2EE

const KEY_STORAGE_PREFIX = 'skylink_e2ee_keypair_';

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = Array.from(new Uint8Array(hashBuffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface StoredKeyPair {
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}

export async function getOrCreateIdentityKeyPair(uid: string): Promise<{
  publicKeyStr: string;
  privateKey: CryptoKey;
}> {
  const storageKey = `${KEY_STORAGE_PREFIX}${uid}`;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed: StoredKeyPair = JSON.parse(raw);
      const privateKey = await crypto.subtle.importKey(
        'jwk',
        parsed.privateJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        ['deriveKey'],
      );
      return {
        publicKeyStr: JSON.stringify(parsed.publicJwk),
        privateKey,
      };
    }
  } catch {
    // Regenerate on parse failure
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey'],
  );
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  localStorage.setItem(storageKey, JSON.stringify({ publicJwk, privateJwk }));

  return {
    publicKeyStr: JSON.stringify(publicJwk),
    privateKey: keyPair.privateKey,
  };
}

async function deriveSharedAesKey(
  myPrivateKey: CryptoKey,
  partnerPublicKeyStr: string,
): Promise<CryptoKey> {
  const partnerJwk: JsonWebKey = JSON.parse(partnerPublicKeyStr);
  const partnerPublicKey = await crypto.subtle.importKey(
    'jwk',
    partnerJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: partnerPublicKey },
    myPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(str: string): Uint8Array {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encryptMessageText(
  plaintext: string,
  myPrivateKey: CryptoKey,
  partnerPublicKeyStr: string,
): Promise<{ ciphertext: string; iv: string }> {
  const aesKey = await deriveSharedAesKey(myPrivateKey, partnerPublicKeyStr);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  return {
    ciphertext: toBase64(new Uint8Array(encrypted)),
    iv: toBase64(iv),
  };
}

export async function decryptMessageText(
  ciphertext: string,
  ivStr: string,
  myPrivateKey: CryptoKey,
  partnerPublicKeyStr: string,
): Promise<string> {
  try {
    const aesKey = await deriveSharedAesKey(myPrivateKey, partnerPublicKeyStr);
    const ivBytes = fromBase64(ivStr);
    const dataBytes = fromBase64(ciphertext);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(ivBytes) },
      aesKey,
      new Uint8Array(dataBytes),
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return 'Encrypted message (key mismatch or rotated device key)';
  }
}
