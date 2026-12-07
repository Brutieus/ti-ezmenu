import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Search, Trash2, Ban, CheckCircle, Images } from 'lucide-react';
import { apiFetch, formatBytes } from '../lib/api';

export function AdminPage() {
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [takedownAssetId, setTakedownAssetId] = useState('');
  const [takedownReason, setTakedownReason] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAdmin = useCallback(async (q = '') => {
    try {
      const [s, u, r] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
        apiFetch('/api/admin/reports'),
      ]);
      setStats(s);
      setUsers(u.users || []);
      setReports(r.reports || []);
    } catch (e: any) {
      setErr(e.message);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const toggleSuspend = async (u: any) => {
    const action = u.status === 'suspended' ? 'unsuspend' : 'suspend';
    await apiFetch(`/api/admin/users/${u.id}/${action}`, { method: 'POST', body: '{}' });
    setMsg(`User ${u.email} ${action}ed.`);
    loadAdmin(query);
  };

  const handleTakedown = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch(`/api/admin/assets/${encodeURIComponent(takedownAssetId.trim())}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: takedownReason }),
      });
      setTakedownAssetId('');
      setTakedownReason('');
      setMsg('Asset taken down and logged in audit trail.');
      loadAdmin(query);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldAlert size={24} color="var(--gold-bright)" /> Admin Console
        </h1>
        <Link to="/admin/media" className="btn btn-gold">
          <Images size={17} /> Moderate Uploaded Images
        </Link>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      {stats && (
        <div className="grid-4" style={{ marginBottom: 24 }}>
          <div className="card">
            <div style={{ color: 'var(--cream-muted)', fontSize: '0.84rem' }}>Accounts</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>{stats.users}</div>
          </div>
          <div className="card">
            <div style={{ color: 'var(--cream-muted)', fontSize: '0.84rem' }}>Paired / Total Screens</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>
              {stats.paired_screens} / {stats.screens}
            </div>
          </div>
          <div className="card">
            <div style={{ color: 'var(--cream-muted)', fontSize: '0.84rem' }}>Ready Menus</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>
              {stats.ready_assets} ({formatBytes(stats.total_storage_bytes)})
            </div>
          </div>
          <div className="card">
            <div style={{ color: 'var(--cream-muted)', fontSize: '0.84rem' }}>Open Abuse Reports</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>{stats.open_reports}</div>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Asset Takedown (Audit Logged)</h2>
          <form onSubmit={handleTakedown}>
            <div className="field">
              <label>Asset ID</label>
              <input
                type="text"
                required
                className="input"
                placeholder="UUID of menu asset"
                value={takedownAssetId}
                onChange={(e) => setTakedownAssetId(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Mandatory Takedown Reason</label>
              <input
                type="text"
                required
                className="input"
                placeholder="e.g. Terms violation / DMCA notice"
                value={takedownReason}
                onChange={(e) => setTakedownReason(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-danger btn-sm">
              Remove Asset & Log Reason
            </button>
          </form>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Abuse Reports Queue</h2>
          {reports.length === 0 ? (
            <p style={{ color: 'var(--stone)', fontSize: '0.9rem' }}>No reports filed.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {reports.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: 10,
                    background: 'var(--bg-walnut)',
                    borderRadius: 8,
                    fontSize: '0.84rem',
                  }}
                >
                  <strong>{r.reason}</strong> ({r.status})
                  {r.asset_id && <div>Asset: {r.asset_id}</div>}
                  {r.reporter_note && <div style={{ color: 'var(--cream-muted)' }}>{r.reporter_note}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Users & Samsung QA Screen Limits</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadAdmin(query);
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              type="text"
              className="input"
              placeholder="Search email or name..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-outline btn-sm">
              <Search size={14} /> Search
            </button>
          </form>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--wood-border)', color: 'var(--cream-muted)' }}>
                <th style={{ padding: 8 }}>Email</th>
                <th style={{ padding: 8 }}>Name / Phone</th>
                <th style={{ padding: 8 }}>Status</th>
                <th style={{ padding: 8 }}>Screen Limit</th>
                <th style={{ padding: 8 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid rgba(59,43,32,0.5)' }}>
                  <td style={{ padding: 8 }}>
                    <strong>{u.email}</strong>
                    {u.role === 'admin' && <span className="badge badge-gold" style={{ marginLeft: 6 }}>Admin</span>}
                  </td>
                  <td style={{ padding: 8 }}>
                    {u.full_name || '—'} {u.phone ? `• ${u.phone}` : ''}
                  </td>
                  <td style={{ padding: 8 }}>
                    <span className={`badge ${u.status === 'active' ? 'badge-green' : 'badge-amber'}`}>{u.status}</span>
                  </td>
                  <td style={{ padding: 8 }}>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      defaultValue={u.screen_limit}
                      onBlur={async (e) => {
                        await apiFetch(`/api/admin/users/${u.id}/screen-limit`, {
                          method: 'PATCH',
                          body: JSON.stringify({ screen_limit: Number(e.target.value) }),
                        });
                        setMsg(`Updated screen limit for ${u.email}.`);
                      }}
                      className="input"
                      style={{ width: 68, padding: '4px 8px' }}
                    />
                  </td>
                  <td style={{ padding: 8, display: 'flex', gap: 6 }}>
                    {u.role !== 'admin' && (
                      <>
                        <button type="button" onClick={() => toggleSuspend(u)} className="btn btn-outline btn-sm">
                          {u.status === 'suspended' ? <CheckCircle size={13} /> : <Ban size={13} />}
                          {u.status === 'suspended' ? 'Unsuspend' : 'Suspend'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete user ${u.email} and all media?`)) return;
                            await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
                            loadAdmin(query);
                          }}
                          className="btn btn-danger btn-sm"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
