import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tv, UploadCloud, QrCode, MonitorCheck, MonitorOff, ArrowRight, HardDrive } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatBytes } from '../lib/api';

export function DashboardPage() {
  const { user } = useAuth();
  const [usage, setUsage] = useState<any>(null);
  const [screens, setScreens] = useState<any[]>([]);

  useEffect(() => {
    apiFetch('/api/account/usage').then(setUsage).catch(() => {});
    apiFetch('/api/screens')
      .then((res) => setScreens(res.screens || []))
      .catch(() => {});
  }, []);

  if (!user) return null;

  const usedBytes = usage?.storage_used_bytes ?? user.storage_used_bytes;
  const quotaBytes = usage?.storage_quota_bytes ?? user.storage_quota_bytes;
  const pct = Math.min(100, (usedBytes / quotaBytes) * 100);

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.85rem' }}>
            Welcome{user.full_name ? `, ${user.full_name}` : ''}
          </h1>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.93rem' }}>
            Manage your digital menu uploads and monitor up to {user.screen_limit} Samsung Smart TVs in real time.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/activate" className="btn btn-outline">
            <QrCode size={16} /> Enter TV Pairing Code
          </Link>
          <Link to="/app/library" className="btn btn-gold">
            <UploadCloud size={16} /> Upload Menu
          </Link>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid-3" style={{ marginBottom: 26 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ color: 'var(--cream-muted)', fontSize: '0.86rem', fontWeight: 600 }}>Cloud Menu Storage</span>
            <HardDrive size={18} color="var(--gold-bright)" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: 8 }}>
            {formatBytes(usedBytes)}{' '}
            <span style={{ fontSize: '0.9rem', color: 'var(--stone)', fontWeight: 500 }}>
              / {formatBytes(quotaBytes)}
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ color: 'var(--cream-muted)', fontSize: '0.86rem', fontWeight: 600 }}>Uploaded Menus</span>
            <UploadCloud size={18} color="var(--gold-bright)" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: 6 }}>
            {usage?.files_used ?? 0}{' '}
            <span style={{ fontSize: '0.9rem', color: 'var(--stone)', fontWeight: 500 }}>
              / {user.file_limit} files
            </span>
          </div>
          <Link to="/app/library" style={{ fontSize: '0.85rem' }}>
            Open Menu Library & Player →
          </Link>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ color: 'var(--cream-muted)', fontSize: '0.86rem', fontWeight: 600 }}>Configured TV Screens</span>
            <Tv size={18} color="var(--gold-bright)" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: 6 }}>
            {screens.length}{' '}
            <span style={{ fontSize: '0.9rem', color: 'var(--stone)', fontWeight: 500 }}>
              / {user.screen_limit} screens
            </span>
          </div>
          <Link to="/app/screens" style={{ fontSize: '0.85rem' }}>
            Configure Screens & Playlists →
          </Link>
        </div>
      </div>

      {/* Live TV Screens Overview */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Your TV Screens</h2>
          <Link to="/app/screens" className="btn btn-outline btn-sm">
            Manage All Screens <ArrowRight size={14} />
          </Link>
        </div>

        {screens.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--cream-muted)' }}>
            <p style={{ marginTop: 0 }}>
              No TV screens set up yet. Open <a href="/tv" target="_blank" rel="noreferrer">/tv</a> on a display or
              create your first screen slot!
            </p>
            <Link to="/app/screens" className="btn btn-gold btn-sm">
              Create First Screen
            </Link>
          </div>
        ) : (
          <div className="grid-2">
            {screens.map((s) => (
              <div
                key={s.id}
                style={{
                  background: 'var(--bg-walnut)',
                  border: '1px solid var(--wood-border)',
                  borderRadius: 12,
                  padding: 16,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{s.name}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--cream-muted)', marginTop: 3 }}>
                    {s.items?.length ?? 0} menu items •{' '}
                    {s.play_mode === 'static' ? 'Static Image' : s.play_mode === 'loop' ? 'Loop Mode' : 'Browse Grid'} •{' '}
                    {s.rotation ? `Portrait ${s.rotation}°` : 'Landscape'}
                  </div>
                </div>
                <div>
                  {s.online ? (
                    <span className="badge badge-green">
                      <MonitorCheck size={13} /> Online
                    </span>
                  ) : s.is_paired ? (
                    <span className="badge badge-amber">Offline</span>
                  ) : (
                    <span className="badge badge-muted">
                      <MonitorOff size={13} /> Unpaired
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
