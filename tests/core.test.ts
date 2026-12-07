import { describe, expect, it } from 'vitest';
import { bytesToBase64Url, hashPassword, verifyPassword } from '../worker/lib/crypto';
import { parseSignupFullName, SIGNUP_FULL_NAME_MAX } from '../worker/lib/signup-name';
import { verifyPasskeyAssertion, verifyPasskeyRegistration } from '../worker/lib/webauthn';
import {
  inspectR2Asset,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from '../worker/lib/media-inspector';

// Helper: In-memory mock R2Bucket supporting head() and range get()
function makeMockBucket(objects: Record<string, Uint8Array | { size: number; headBytes: Uint8Array }>): R2Bucket {
  return {
    async head(key: string) {
      const item = objects[key];
      if (!item) return null;
      const size = item instanceof Uint8Array ? item.byteLength : item.size;
      return { size } as any;
    },
    async get(key: string, opts?: { range?: { offset?: number; length?: number } }) {
      const item = objects[key];
      if (!item) return null;
      const bytes = item instanceof Uint8Array ? item : item.headBytes;
      const offset = opts?.range?.offset ?? 0;
      const len = opts?.range?.length ?? bytes.byteLength - offset;
      const slice = bytes.slice(offset, Math.min(bytes.byteLength, offset + len));
      return {
        size: item instanceof Uint8Array ? item.byteLength : item.size,
        async arrayBuffer() {
          return slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength);
        },
      } as any;
    },
  } as unknown as R2Bucket;
}

function makePngHeader(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(32);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length = 13
  buf[11] = 13;
  buf.set([0x49, 0x48, 0x44, 0x52], 12); // 'IHDR'
  const dv = new DataView(buf.buffer);
  dv.setUint32(16, width, false);
  dv.setUint32(20, height, false);
  return buf;
}

function box(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  new DataView(out.buffer).setUint32(0, out.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

function makeSyntheticMp4(opts: {
  codec: string;
  width: number;
  height: number;
  fps: number;
  faststart?: boolean;
}): Uint8Array {
  const ftyp = box('ftyp', new TextEncoder().encode('isom\x00\x00\x02\x00'));

  // mvhd (version 0: 12 bytes + timescale + duration = 24 bytes min)
  const mvhdPayload = new Uint8Array(24);
  const mvhdDv = new DataView(mvhdPayload.buffer);
  mvhdDv.setUint32(12, 1000, false);
  mvhdDv.setUint32(16, 5000, false);
  const mvhd = box('mvhd', mvhdPayload);

  // hdlr ('vide' at offset 8..12)
  const hdlrPayload = new Uint8Array(16);
  hdlrPayload.set(new TextEncoder().encode('vide'), 8);
  const hdlr = box('hdlr', hdlrPayload);

  // mdhd (timescale = 30000, duration = 150000 -> 5s)
  const mdhdPayload = new Uint8Array(24);
  const mdhdDv = new DataView(mdhdPayload.buffer);
  mdhdDv.setUint32(12, 30000, false);
  mdhdDv.setUint32(16, 150000, false);
  const mdhd = box('mdhd', mdhdPayload);

  // stsd with VisualSampleEntry (width at +32, height at +34 from entry start)
  const entry = new Uint8Array(40);
  const entryDv = new DataView(entry.buffer);
  entryDv.setUint32(0, 40, false);
  for (let i = 0; i < 4; i++) entry[4 + i] = opts.codec.charCodeAt(i);
  entryDv.setUint16(32, opts.width, false);
  entryDv.setUint16(34, opts.height, false);

  const stsdPayload = new Uint8Array(8 + entry.length);
  new DataView(stsdPayload.buffer).setUint32(4, 1, false);
  stsdPayload.set(entry, 8);
  const stsd = box('stsd', stsdPayload);

  // stts: 1 entry -> sampleCount = opts.fps * 5, sampleDelta = 30000 / opts.fps
  const sttsPayload = new Uint8Array(16);
  const sttsDv = new DataView(sttsPayload.buffer);
  sttsDv.setUint32(4, 1, false); // entry_count = 1
  sttsDv.setUint32(8, Math.round(opts.fps * 5), false);
  sttsDv.setUint32(12, Math.round(30000 / opts.fps), false);
  const stts = box('stts', sttsPayload);

  const stbl = box('stbl', concatBytes(stsd, stts));
  const minf = box('minf', stbl);
  const mdia = box('mdia', concatBytes(mdhd, hdlr, minf));
  const trak = box('trak', mdia);
  const moov = box('moov', concatBytes(mvhd, trak));
  const mdat = box('mdat', new Uint8Array(64));

  return opts.faststart === false ? concatBytes(ftyp, mdat, moov) : concatBytes(ftyp, moov, mdat);
}

// Encode raw 64-byte IEEE P1363 ECDSA signature (r || s) into ASN.1 DER (what WebAuthn authenticators emit)
function p1363ToDer(sig: Uint8Array): Uint8Array {
  function encodeInt(raw: Uint8Array): Uint8Array {
    let i = 0;
    while (i < raw.length - 1 && raw[i] === 0) i++;
    let trimmed = raw.slice(i);
    if (trimmed[0] & 0x80) {
      const prefixed = new Uint8Array(trimmed.length + 1);
      prefixed.set(trimmed, 1);
      trimmed = prefixed;
    }
    const out = new Uint8Array(2 + trimmed.length);
    out[0] = 0x02;
    out[1] = trimmed.length;
    out.set(trimmed, 2);
    return out;
  }
  const rDer = encodeInt(sig.slice(0, 32));
  const sDer = encodeInt(sig.slice(32, 64));
  const seq = new Uint8Array(2 + rDer.length + sDer.length);
  seq[0] = 0x30;
  seq[1] = rDer.length + sDer.length;
  seq.set(rDer, 2);
  seq.set(sDer, 2 + rDer.length);
  return seq;
}

describe('PBKDF2-SHA-256 Password Hashing', () => {
  it('hashes with 100,000 iterations and verifies accurately', async () => {
    const hash = await hashPassword('MenuBoardPass2026!');
    expect(hash.startsWith('pbkdf2$100000$')).toBe(true);
    expect(await verifyPassword('MenuBoardPass2026!', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword123!', hash)).toBe(false);
  });
});

describe('WebAuthn / Passkey Cryptographic Verifier', () => {
  it('verifies ECDSA P-256 passkey registration and login assertion end-to-end', async () => {
    const keyPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const spkiBuf = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const publicKeySpki = bytesToBase64Url(new Uint8Array(spkiBuf));

    const rpId = 'tiezmenu.com';
    const origin = 'https://tiezmenu.com';
    const rpIdHash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rpId)));

    const authData = new Uint8Array(37);
    authData.set(rpIdHash, 0);
    authData[32] = 0x05; // User Present + User Verified
    new DataView(authData.buffer).setUint32(33, 1, false);

    const regChallenge = 'reg-challenge-xyz';
    const regClientData = bytesToBase64Url(
      new TextEncoder().encode(JSON.stringify({ type: 'webauthn.create', challenge: regChallenge, origin }))
    );

    const regResult = await verifyPasskeyRegistration({
      expectedChallenge: regChallenge,
      expectedOrigin: origin,
      expectedRpId: rpId,
      credentialId: 'cred-123',
      clientDataJSON: regClientData,
      authenticatorData: bytesToBase64Url(authData),
      publicKeySpki,
      algorithm: -7,
    });
    expect(regResult.counter).toBe(1);

    // Now test login assertion with counter = 2
    const assertAuthData = new Uint8Array(37);
    assertAuthData.set(rpIdHash, 0);
    assertAuthData[32] = 0x05;
    new DataView(assertAuthData.buffer).setUint32(33, 2, false);

    const loginChallenge = 'login-challenge-abc';
    const loginClientBytes = new TextEncoder().encode(
      JSON.stringify({ type: 'webauthn.get', challenge: loginChallenge, origin })
    );
    const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', loginClientBytes));
    const signedPayload = concatBytes(assertAuthData, clientHash);

    const p1363Sig = new Uint8Array(
      await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keyPair.privateKey, signedPayload)
    );
    const derSig = p1363ToDer(p1363Sig);

    const assertResult = await verifyPasskeyAssertion({
      expectedChallenge: loginChallenge,
      expectedOrigin: origin,
      expectedRpId: rpId,
      storedPublicKeySpki: publicKeySpki,
      storedAlgorithm: -7,
      storedCounter: 1,
      clientDataJSON: bytesToBase64Url(loginClientBytes),
      authenticatorData: bytesToBase64Url(assertAuthData),
      signature: bytesToBase64Url(derSig),
    });
    expect(assertResult.newCounter).toBe(2);
  });
});

describe('Three-Layer Media Inspector (Build Plan Limits)', () => {
  it('enforces PNG magic bytes, 10 MiB ceiling, 1920px warning, and 4096px rejection', async () => {
    const valid1080 = makePngHeader(1920, 1080);
    const warn2k = makePngHeader(2560, 1440);
    const reject5k = makePngHeader(5000, 3000);
    const fakePng = new TextEncoder().encode('<!doctype html>not a png');

    const bucket = makeMockBucket({
      'ok.png': valid1080,
      'warn.png': warn2k,
      'huge-dim.png': reject5k,
      'fake.png': fakePng,
      'over-10mib.png': { size: MAX_IMAGE_BYTES + 1, headBytes: valid1080 },
    });

    const r1 = await inspectR2Asset(bucket, 'ok.png');
    expect(r1.ok).toBe(true);
    expect(r1.warnings).toHaveLength(0);

    const r2 = await inspectR2Asset(bucket, 'warn.png');
    expect(r2.ok).toBe(true);
    expect(r2.warnings.length).toBeGreaterThan(0);

    const r3 = await inspectR2Asset(bucket, 'huge-dim.png');
    expect(r3.ok).toBe(false);
    expect(r3.rejectCode).toBe('image_dimensions');

    const r4 = await inspectR2Asset(bucket, 'fake.png');
    expect(r4.ok).toBe(false);
    expect(r4.rejectCode).toBe('bad_magic');

    const r5 = await inspectR2Asset(bucket, 'over-10mib.png');
    expect(r5.ok).toBe(false);
    expect(r5.rejectCode).toBe('image_size');
  });

  it('enforces MP4 H.264 codec, 1080p landscape/portrait, <=30fps, 95 MiB boundary, and +faststart warning', async () => {
    const ok1080p30 = makeSyntheticMp4({ codec: 'avc1', width: 1920, height: 1080, fps: 30 });
    const okPortrait = makeSyntheticMp4({ codec: 'avc1', width: 1080, height: 1920, fps: 29.97 });
    const bad60fps = makeSyntheticMp4({ codec: 'avc1', width: 1920, height: 1080, fps: 60 });
    const bad4k = makeSyntheticMp4({ codec: 'avc1', width: 3840, height: 2160, fps: 30 });
    const badHevc = makeSyntheticMp4({ codec: 'hvc1', width: 1920, height: 1080, fps: 30 });
    const noFaststart = makeSyntheticMp4({ codec: 'avc1', width: 1920, height: 1080, fps: 30, faststart: false });

    const bucket = makeMockBucket({
      '1080p30.mp4': ok1080p30,
      'portrait.mp4': okPortrait,
      'exact95.mp4': { size: MAX_VIDEO_BYTES, headBytes: ok1080p30 },
      'over95.mp4': { size: MAX_VIDEO_BYTES + 1, headBytes: ok1080p30 },
      '60fps.mp4': bad60fps,
      '4k30.mp4': bad4k,
      'hevc.mp4': badHevc,
      'slowstart.mp4': noFaststart,
    });

    expect((await inspectR2Asset(bucket, '1080p30.mp4')).ok).toBe(true);
    expect((await inspectR2Asset(bucket, 'portrait.mp4')).ok).toBe(true);
    expect((await inspectR2Asset(bucket, 'exact95.mp4')).ok).toBe(true);

    const over95 = await inspectR2Asset(bucket, 'over95.mp4');
    expect(over95.ok).toBe(false);
    expect(over95.rejectCode).toBe('video_size');

    const r60 = await inspectR2Asset(bucket, '60fps.mp4');
    expect(r60.ok).toBe(false);
    expect(r60.rejectCode).toBe('video_fps');

    const r4k = await inspectR2Asset(bucket, '4k30.mp4');
    expect(r4k.ok).toBe(false);
    expect(r4k.rejectCode).toBe('video_resolution');

    const rhevc = await inspectR2Asset(bucket, 'hevc.mp4');
    expect(rhevc.ok).toBe(false);
    expect(rhevc.rejectCode).toBe('video_codec');

    const rslow = await inspectR2Asset(bucket, 'slowstart.mp4');
    expect(rslow.ok).toBe(true);
    expect(rslow.warnings.some((w) => w.includes('+faststart'))).toBe(true);
  });
});

describe('Signup full name validation', () => {
  it('requires a trimmed non-empty name', () => {
    expect(parseSignupFullName('').ok).toBe(false);
    expect(parseSignupFullName('   ').ok).toBe(false);
    expect(parseSignupFullName(undefined).ok).toBe(false);
    expect(parseSignupFullName(null).ok).toBe(false);
    const empty = parseSignupFullName(' ');
    if (empty.ok) throw new Error('expected failure');
    expect(empty.error).toMatch(/name or restaurant name/i);
  });

  it('accepts a trimmed name and rejects overly long values', () => {
    const ok = parseSignupFullName('  Oak & Ember Grill  ');
    expect(ok).toEqual({ ok: true, value: 'Oak & Ember Grill' });
    const tooLong = parseSignupFullName('A'.repeat(SIGNUP_FULL_NAME_MAX + 1));
    expect(tooLong.ok).toBe(false);
    const atMax = parseSignupFullName('A'.repeat(SIGNUP_FULL_NAME_MAX));
    expect(atMax).toEqual({ ok: true, value: 'A'.repeat(SIGNUP_FULL_NAME_MAX) });
  });
});

