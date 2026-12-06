import { base64UrlToBytes, timingSafeEqualBytes } from './crypto';

export interface RegistrationVerifyInput {
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
  credentialId: string;
  clientDataJSON: string; // base64url
  authenticatorData: string; // base64url
  publicKeySpki: string; // base64url SPKI from AuthenticatorAttestationResponse.getPublicKey()
  algorithm: number; // -7 (ES256) or -257 (RS256)
}

export interface AssertionVerifyInput {
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
  storedPublicKeySpki: string;
  storedAlgorithm: number;
  storedCounter: number;
  clientDataJSON: string; // base64url
  authenticatorData: string; // base64url
  signature: string; // base64url
}

async function sha256Bytes(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

function derToP1363(der: Uint8Array, partLen = 32): Uint8Array<ArrayBuffer> {
  // Convert ASN.1 DER SEQUENCE { INTEGER r, INTEGER s } -> raw r || s for Web Crypto ECDSA
  if (der.length < 8 || der[0] !== 0x30) {
    throw new Error('Invalid ECDSA DER signature');
  }
  let offset = 2;
  if (der[1] & 0x80) {
    offset = 2 + (der[1] & 0x7f);
  }
  if (der[offset] !== 0x02) throw new Error('Invalid DER r tag');
  const rLen = der[offset + 1];
  let r = der.slice(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (der[offset] !== 0x02) throw new Error('Invalid DER s tag');
  const sLen = der[offset + 1];
  let s = der.slice(offset + 2, offset + 2 + sLen);

  while (r.length > partLen && r[0] === 0x00) r = r.slice(1);
  while (s.length > partLen && s[0] === 0x00) s = s.slice(1);
  if (r.length > partLen || s.length > partLen) {
    throw new Error('ECDSA coordinate length overflow');
  }

  const out = new Uint8Array(new ArrayBuffer(partLen * 2));
  out.set(r, partLen - r.length);
  out.set(s, partLen * 2 - s.length);
  return out;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

export async function verifyPasskeyRegistration(input: RegistrationVerifyInput): Promise<{ counter: number }> {
  const clientDataBytes = base64UrlToBytes(input.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };

  if (clientData.type !== 'webauthn.create') {
    throw new Error('Invalid WebAuthn ceremony type');
  }
  if (clientData.challenge !== input.expectedChallenge) {
    throw new Error('WebAuthn challenge mismatch');
  }
  if (clientData.origin !== input.expectedOrigin) {
    throw new Error(`WebAuthn origin mismatch: got ${clientData.origin}`);
  }

  const authData = base64UrlToBytes(input.authenticatorData);
  if (authData.length < 37) {
    throw new Error('Authenticator data too short');
  }

  const expectedRpIdHash = await sha256Bytes(new TextEncoder().encode(input.expectedRpId));
  const actualRpIdHash = authData.slice(0, 32);
  if (!timingSafeEqualBytes(expectedRpIdHash, actualRpIdHash)) {
    throw new Error('WebAuthn RP ID hash mismatch');
  }

  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  if (!userPresent) {
    throw new Error('WebAuthn user presence flag missing');
  }

  const counter = readUint32BE(authData, 33);

  // Validate that the SPKI public key imports cleanly into Web Crypto
  const spkiBytes = base64UrlToBytes(input.publicKeySpki);
  if (input.algorithm === -7) {
    await crypto.subtle.importKey(
      'spki',
      spkiBytes,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
  } else if (input.algorithm === -257) {
    await crypto.subtle.importKey(
      'spki',
      spkiBytes,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
  } else {
    throw new Error(`Unsupported WebAuthn algorithm: ${input.algorithm}`);
  }

  return { counter };
}

export async function verifyPasskeyAssertion(input: AssertionVerifyInput): Promise<{ newCounter: number }> {
  const clientDataBytes = base64UrlToBytes(input.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };

  if (clientData.type !== 'webauthn.get') {
    throw new Error('Invalid WebAuthn assertion type');
  }
  if (clientData.challenge !== input.expectedChallenge) {
    throw new Error('WebAuthn challenge mismatch');
  }
  if (clientData.origin !== input.expectedOrigin) {
    throw new Error('WebAuthn origin mismatch');
  }

  const authData = base64UrlToBytes(input.authenticatorData);
  if (authData.length < 37) {
    throw new Error('Authenticator data too short');
  }

  const expectedRpIdHash = await sha256Bytes(new TextEncoder().encode(input.expectedRpId));
  const actualRpIdHash = authData.slice(0, 32);
  if (!timingSafeEqualBytes(expectedRpIdHash, actualRpIdHash)) {
    throw new Error('WebAuthn RP ID hash mismatch');
  }

  const flags = authData[32];
  if ((flags & 0x01) === 0) {
    throw new Error('WebAuthn user presence required');
  }

  const newCounter = readUint32BE(authData, 33);
  if (input.storedCounter > 0 && newCounter > 0 && newCounter <= input.storedCounter) {
    throw new Error('Passkey replay detected (signature counter did not advance)');
  }

  const clientDataHash = await sha256Bytes(clientDataBytes);
  const signedPayload = new Uint8Array(new ArrayBuffer(authData.length + clientDataHash.length));
  signedPayload.set(authData, 0);
  signedPayload.set(clientDataHash, authData.length);

  const spkiBytes = base64UrlToBytes(input.storedPublicKeySpki);
  const sigBytes = base64UrlToBytes(input.signature);

  let valid = false;
  if (input.storedAlgorithm === -7) {
    const key = await crypto.subtle.importKey(
      'spki',
      spkiBytes,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const p1363Sig = derToP1363(sigBytes, 32);
    valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      p1363Sig,
      signedPayload
    );
  } else if (input.storedAlgorithm === -257) {
    const key = await crypto.subtle.importKey(
      'spki',
      spkiBytes,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    valid = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      key,
      sigBytes,
      signedPayload
    );
  }

  if (!valid) {
    throw new Error('Invalid passkey cryptographic signature');
  }

  return { newCounter };
}
