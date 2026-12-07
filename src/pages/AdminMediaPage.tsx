import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Ban, Eye, Image as ImageIcon, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { apiFetch, formatBytes } from '../lib/api';

interface AdminMediaItem {
  id: string;
  name: string;
  kind: 'image' | 'video';
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  media_url: string;
  created_at: string;
  user_id: string;
  owner_email: string;
  owner_name: string | null;
  owner_status: string;
}

const PAGE_SIZE = 60;

export function AdminMediaPage() {
  const [items, setItems] = useState<AdminMediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [kind, setKind] = useState<'image' | 'video' | 'all'>('image');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [lightboxItem, setLightboxItem] = useState<AdminMediaItem | null>(null);
  const [removingItem, setRemovingItem] = useState<AdminMediaItem | null>(null);
  const [removeReason, setRemoveReason] = useState('Illegal or prohibited content');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMedia = useCallback(
    async (nextKind = kind, nextQuery = query, nextOffset = offset) => {
      setLoading(true);
      setErr('');
      try {
        const params = new URLSearchParams({
          kind: nextKind,
          limit: String(PAGE_SIZE),
          offset: String(nextOffset),
        });
        if (nextQuery.trim()) params.set('q', nextQuery.trim());
        const data = await apiFetch<{ total: number; items: AdminMediaItem[] }>(`/api/admin/media?${params.toString()}`);
        setItems(data.items || []);
        setTotal(data.total || 0);
      } catch (e: any) {
        setErr(e.message || 'Failed to load uploaded media.');
      } finally {
        setLoading(false);
      }
    },
    [kind, query, offset]
  );

  useEffect(() => {
    loadMedia(kind, query, offset);
  }, [kind, offset]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setOffset(0);
    loadMedia(kind, query, 0);
  };

  const confirmRemove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removingItem) return;
    const reason = removeReason.trim();
    if (!reason) return;
    setBusyId(removingItem.id);
    setErr('');
    try {
      await apiFetch(`/api/admin/assets/${encodeURIComponent(removingItem.id)}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason }),
      });
      setMsg(`Removed "${removingItem.name}" (${removingItem.owner_email}) from R2 and all screens.`);
      if (lightboxItem?.id === removingItem.id) setLightboxItem(null);
      setRemovingItem(null);
      setRemoveReason('Illegal or prohibited content');
      await loadMedia(kind, query, offset);
    } catch (e: any) {
      setErr(e.message || 'Failed to remove media.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendOwner = async (item: AdminMediaItem) => {
    if (!window.confirm(`Suspend account ${item.owner_email}? Their sessions will be revoked immediately.`)) return;
    setBusyId(item.id);
    setErr('');
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(item.user_id)}/suspend`, {
        method: 'POST',
        body: '{}',
      });
      setMsg(`Suspended user ${item.owner_email}.`);
      await loadMedia(kind, query, offset);
    } catch (e: any) {
      setErr(e.message || 'Failed to suspend user.');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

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
        <div>
          <Link
            to="/admin"
            className="btn btn-outline btn-sm"
            style={{ marginBottom: 10, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ArrowLeft size={14} /> Back to Admin Console
          </Link>
          <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={24} color="var(--gold-bright)" /> Uploaded Media Moderation
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--cream-muted)', fontSize: '0.92rem' }}>
            Review every uploaded image across the platform and immediately remove any illegal or prohibited content.
          </p>
        </div>

        <div className="badge badge-gold" style={{ fontSize: '0.88rem', padding: '6px 12px' }}>
          <ImageIcon size={14} /> {total} {kind === 'image' ? 'Images' : kind === 'video' ? 'Videos' : 'Files'}
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      {/* Filter & Search Bar */}
      <div
        className="card"
        style={{
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['image', 'video', 'all'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setKind(k);
                setOffset(0);
              }}
              className={`btn btn-sm ${kind === k ? 'btn-gold' : 'btn-outline'}`}
            >
              {k === 'image' ? 'Images Only' : k === 'video' ? 'Videos Only' : 'All Media'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="input"
            style={{ minWidth: 240 }}
            placeholder="Search filename or uploader email..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-outline btn-sm">
            <Search size={14} /> Search
          </button>
        </form>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--cream-muted)' }}>
          Loading uploaded media...
        </div>
      ) : items.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--cream-muted)' }}>
          No uploaded {kind === 'image' ? 'images' : kind === 'video' ? 'videos' : 'media'} found.
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            {items.map((item) => (
              <div
                key={item.id}
                className="card"
                style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div
                  onClick={() => setLightboxItem(item)}
                  style={{
                    position: 'relative',
                    aspectRatio: '16 / 9',
                    background: '#111317',
                    borderRadius: 8,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    border: '1px solid var(--wood-border)',
                  }}
                  title="Click to inspect full size"
                >
                  {item.kind === 'image' ? (
                    <img
                      src={item.media_url}
                      alt={item.name}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                    />
                  ) : (
                    <video
                      src={item.media_url}
                      muted
                      preload="metadata"
                      style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                    />
                  )}
                  <span
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      background: 'rgba(17,19,23,0.82)',
                      color: '#fff',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: 999,
                    }}
                  >
                    {item.width && item.height ? `${item.width}×${item.height}` : item.kind.toUpperCase()}
                  </span>
                </div>

                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={item.name}
                  >
                    {item.name}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--cream-muted)', marginTop: 2 }}>
                    <strong>{item.owner_email}</strong>
                    {item.owner_status === 'suspended' && (
                      <span className="badge badge-amber" style={{ marginLeft: 6, fontSize: '0.68rem' }}>
                        Suspended
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--stone)', marginTop: 2 }}>
                    {formatBytes(item.size)} • {new Date(item.created_at).toLocaleString()}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
                  <button
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="btn btn-outline btn-sm"
                    style={{ flex: 1 }}
                  >
                    <Eye size={13} /> Inspect
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => {
                      setRemovingItem(item);
                      setRemoveReason('Illegal or prohibited content');
                    }}
                    className="btn btn-danger btn-sm"
                    style={{ flex: 1 }}
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                  {item.owner_status !== 'suspended' && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleSuspendOwner(item)}
                      className="btn btn-outline btn-sm"
                      title={`Suspend ${item.owner_email}`}
                    >
                      <Ban size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 24 }}>
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                className="btn btn-outline btn-sm"
              >
                Previous
              </button>
              <span style={{ fontSize: '0.88rem', color: 'var(--cream-muted)' }}>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className="btn btn-outline btn-sm"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {/* Full-Size Inspection Lightbox */}
      {lightboxItem && (
        <div
          onClick={() => setLightboxItem(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,18,22,0.85)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card"
            style={{ maxWidth: 960, width: '100%', maxHeight: '92vh', overflow: 'auto', padding: 18 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{lightboxItem.name}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--cream-muted)' }}>
                  Uploaded by <strong>{lightboxItem.owner_email}</strong> • {formatBytes(lightboxItem.size)}
                  {lightboxItem.width && lightboxItem.height ? ` • ${lightboxItem.width}×${lightboxItem.height}` : ''}
                </div>
              </div>
              <button type="button" onClick={() => setLightboxItem(null)} className="btn btn-ghost btn-sm">
                <X size={18} />
              </button>
            </div>

            <div style={{ background: '#111317', borderRadius: 10, overflow: 'hidden', textAlign: 'center' }}>
              {lightboxItem.kind === 'image' ? (
                <img
                  src={lightboxItem.media_url}
                  alt={lightboxItem.name}
                  style={{ maxWidth: '100%', maxHeight: '68vh', objectFit: 'contain', display: 'inline-block' }}
                />
              ) : (
                <video
                  src={lightboxItem.media_url}
                  controls
                  style={{ maxWidth: '100%', maxHeight: '68vh', display: 'inline-block' }}
                />
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, flexWrap: 'wrap', gap: 8 }}>
              <code style={{ fontSize: '0.76rem', color: 'var(--stone)' }}>Asset ID: {lightboxItem.id}</code>
              <div style={{ display: 'flex', gap: 8 }}>
                {lightboxItem.owner_status !== 'suspended' && (
                  <button
                    type="button"
                    onClick={() => handleSuspendOwner(lightboxItem)}
                    className="btn btn-outline btn-sm"
                  >
                    <Ban size={14} /> Suspend User
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRemovingItem(lightboxItem);
                    setRemoveReason('Illegal or prohibited content');
                  }}
                  className="btn btn-danger btn-sm"
                >
                  <Trash2 size={14} /> Remove Asset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Removal Modal */}
      {removingItem && (
        <div
          onClick={() => setRemovingItem(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,18,22,0.75)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ maxWidth: 480, width: '100%' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Trash2 size={18} color="#DC2626" /> Remove Uploaded Media
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--cream-muted)' }}>
              This permanently deletes <strong>{removingItem.name}</strong> (uploaded by{' '}
              <strong>{removingItem.owner_email}</strong>) from R2 storage and removes it from all TV screens
              immediately.
            </p>
            <form onSubmit={confirmRemove}>
              <div className="field">
                <label>Moderation Reason (logged in audit trail)</label>
                <input
                  type="text"
                  required
                  className="input"
                  value={removeReason}
                  onChange={(e) => setRemoveReason(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" onClick={() => setRemovingItem(null)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={busyId === removingItem.id} className="btn btn-danger btn-sm">
                  {busyId === removingItem.id ? 'Removing...' : 'Confirm Remove'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
