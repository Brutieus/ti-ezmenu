// API Client & Browser WebAuthn (Fingerprint / Biometric Passkey) Helpers

export async function apiFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (init?.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    err.data = data;
    throw err;
  }
  return data as T;
}

function base64UrlToArrayBuffer(b64url: string): ArrayBuffer {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function arrayBufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials?.create === 'function'
  );
}

export async function registerPasskeyInBrowser(options?: {
  deviceName?: string;
  replaceProvider?: 'google' | 'x' | 'password';
}): Promise<void> {
  if (!isPasskeySupported()) {
    throw new Error('Passkeys (WebAuthn) are not supported in this browser.');
  }

  const serverOpts = await apiFetch('/api/auth/passkey/register/options', {
    method: 'POST',
    body: JSON.stringify({ replace_provider: options?.replaceProvider }),
  });

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToArrayBuffer(serverOpts.challenge),
    rp: serverOpts.rp,
    user: {
      id: base64UrlToArrayBuffer(serverOpts.user.id),
      name: serverOpts.user.name,
      displayName: serverOpts.user.displayName,
    },
    pubKeyCredParams: serverOpts.pubKeyCredParams,
    timeout: serverOpts.timeout,
    attestation: serverOpts.attestation,
    authenticatorSelection: serverOpts.authenticatorSelection,
    excludeCredentials: (serverOpts.excludeCredentials || []).map((c: any) => ({
      type: 'public-key',
      id: base64UrlToArrayBuffer(c.id),
    })),
  };

  const cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  if (!cred) {
    throw new Error('Passkey registration was cancelled.');
  }

  const resp = cred.response as AuthenticatorAttestationResponse;
  const pubKeyBuf = resp.getPublicKey?.();
  if (!pubKeyBuf) {
    throw new Error('Your browser did not expose the passkey SPKI public key. Please use Chrome, Edge, or Safari.');
  }

  await apiFetch('/api/auth/passkey/register/verify', {
    method: 'POST',
    body: JSON.stringify({
      challenge: serverOpts.challenge,
      credentialId: arrayBufferToBase64Url(cred.rawId),
      clientDataJSON: arrayBufferToBase64Url(resp.clientDataJSON),
      authenticatorData: arrayBufferToBase64Url(resp.getAuthenticatorData()),
      publicKeySpki: arrayBufferToBase64Url(pubKeyBuf),
      algorithm: resp.getPublicKeyAlgorithm?.() ?? -7,
      transports: resp.getTransports?.() ?? [],
      deviceName: options?.deviceName || `${navigator.platform || 'Device'} Biometric Passkey`,
    }),
  });
}

export async function loginWithPasskeyInBrowser(email?: string): Promise<void> {
  if (!isPasskeySupported()) {
    throw new Error('Passkeys (WebAuthn) are not supported in this browser.');
  }

  const serverOpts = await apiFetch('/api/auth/passkey/login/options', {
    method: 'POST',
    body: JSON.stringify({ email: email || undefined }),
  });

  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToArrayBuffer(serverOpts.challenge),
    rpId: serverOpts.rpId,
    timeout: serverOpts.timeout,
    userVerification: serverOpts.userVerification,
    allowCredentials: (serverOpts.allowCredentials || []).map((c: any) => ({
      type: 'public-key',
      id: base64UrlToArrayBuffer(c.id),
      transports: c.transports,
    })),
  };

  const assertion = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  if (!assertion) {
    throw new Error('Passkey sign-in was cancelled.');
  }

  const resp = assertion.response as AuthenticatorAssertionResponse;
  await apiFetch('/api/auth/passkey/login/verify', {
    method: 'POST',
    body: JSON.stringify({
      challenge: serverOpts.challenge,
      credentialId: arrayBufferToBase64Url(assertion.rawId),
      clientDataJSON: arrayBufferToBase64Url(resp.clientDataJSON),
      authenticatorData: arrayBufferToBase64Url(resp.authenticatorData),
      signature: arrayBufferToBase64Url(resp.signature),
    }),
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
