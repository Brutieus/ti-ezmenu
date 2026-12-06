import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { QrCode, Tv, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

export function ActivatePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';

  const [code, setCode] = useState(initialCode);
  const [lookup, setLookup] = useState<any | null>(null);
  const [selectedScreenId, setSelectedScreenId] = useState<string>('new');
  const [newScreenName, setNewScreenName] = useState('Main Menu TV');
  const [busy, setBusy] = useState(false);
  const [approvedName, setApprovedName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && !user) {
      const target = `/activate${initialCode ? `?code=${encodeURIComponent(initialCode)}` : ''}`;
      navigate(`/login?redirect=${encodeURIComponent(target)}`, { replace: true });
    }
  }, [loading, user, initialCode, navigate]);

  useEffect(() => {
    if (user && initialCode) {
      handleLookup(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, initialCode]);

  const handleLookup = async (raw: string) => {
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch(`/api/device/lookup?code=${encodeURIComponent(raw)}`);
      setLookup(res);
      if ((res.screens?.length ?? 0) >= res.screen_limit && res.screens[0]) {
        setSelectedScreenId(res.screens[0].id);
      } else {
        setSelectedScreenId('new');
      }
    } catch (e: any) {
      setError(e.message || 'Invalid or expired code.');
      setLookup(null);
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookup) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch('/api/device/approve', {
        method: 'POST',
        body: JSON.stringify({
          user_code: lookup.code,
          screen_id: selectedScreenId === 'new' ? undefined : selectedScreenId,
          screen_name: selectedScreenId === 'new' ? newScreenName : undefined,
        }),
      });
      setApprovedName(res.screen_name);
    } catch (e: any) {
      setError(e.message || 'Could not approve TV.');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user) return null;

  return (
    <div className="container" style={{ maxWidth: 480 }}>
      <div className="card card-gold" style={{ padding: 28 }}>
        {approvedName ? (
          <div style={{ textAlign: 'center' }}>
            <CheckCircle2 size={48} color="var(--success)" style={{ marginBottom: 12 }} />
            <h1 style={{ margin: '0 0 8px', fontSize: '1.55rem' }}>TV Paired!</h1>
            <p style={{ color: 'var(--cream-muted)', marginBottom: 22 }}>
              <strong>{approvedName}</strong> is now linked to your account and will load its assigned digital menus
              within seconds.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <Link to="/app/screens" className="btn btn-gold">
                Assign Menus to TV
              </Link>
              <Link to="/app/library" className="btn btn-outline">
                Upload Menus
              </Link>
            </div>
          </div>
        ) : !lookup ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup(code);
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: 20 }}>
              <QrCode size={36} color="var(--gold-bright)" style={{ marginBottom: 8 }} />
              <h1 style={{ margin: '0 0 6px', fontSize: '1.55rem' }}>Pair Your Samsung TV</h1>
              <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.9rem' }}>
                Enter the 8-character code shown on your Samsung TV or <code>/tv</code> screen.
              </p>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <div className="field">
              <label htmlFor="pairCode">TV Pairing Code</label>
              <input
                id="pairCode"
                type="text"
                required
                className="input"
                style={{
                  textAlign: 'center',
                  fontSize: '1.4rem',
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  fontWeight: 800,
                }}
                placeholder="ABCD-EFGH"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </div>

            <button type="submit" disabled={busy} className="btn btn-gold" style={{ width: '100%' }}>
              {busy ? 'Checking Code...' : 'Find TV'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleApprove}>
            <div style={{ textAlign: 'center', marginBottom: 18 }}>
              <Tv size={34} color="var(--gold-bright)" style={{ marginBottom: 6 }} />
              <h2 style={{ margin: '0 0 4px' }}>Approve TV ({lookup.code})</h2>
              <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.86rem' }}>
                Platform: {lookup.platform?.toUpperCase()} • Choose which screen slot this TV should play.
              </p>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <div className="field">
              <label>Assign to Screen Slot</label>
              <select
                className="select"
                value={selectedScreenId}
                onChange={(e) => setSelectedScreenId(e.target.value)}
              >
                {(lookup.screens?.length ?? 0) < lookup.screen_limit && (
                  <option value="new">+ Create New Screen Slot ({lookup.screens.length}/{lookup.screen_limit} used)</option>
                )}
                {(lookup.screens || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.is_paired ? '(Replace currently paired TV)' : '(Unpaired slot)'}
                  </option>
                ))}
              </select>
            </div>

            {selectedScreenId === 'new' && (
              <div className="field">
                <label>Name This TV Screen</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="e.g. Front Counter Menu"
                  value={newScreenName}
                  onChange={(e) => setNewScreenName(e.target.value)}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch('/api/device/deny', {
                    method: 'POST',
                    body: JSON.stringify({ user_code: lookup.code }),
                  });
                  setLookup(null);
                }}
                className="btn btn-outline"
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn btn-gold" style={{ flex: 2 }}>
                {busy ? 'Pairing...' : 'Approve & Pair TV'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
