import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Tv,
  Plus,
  RefreshCw,
  Unplug,
  Trash2,
  ArrowUp,
  ArrowDown,
  QrCode,
  RotateCw,
  MonitorCheck,
  Sparkles,
  Check,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export function ScreensPage() {
  const [screens, setScreens] = useState<any[]>([]);
  const [screenLimit, setScreenLimit] = useState(4);
  const [library, setLibrary] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newScreenName, setNewScreenName] = useState('');
  const [creating, setCreating] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [scrRes, libRes] = await Promise.all([apiFetch('/api/screens'), apiFetch('/api/assets')]);
      setScreens(scrRes.screens || []);
      setScreenLimit(scrRes.screen_limit || 4);
      setLibrary(libRes.assets || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateScreen = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreating(true);
    try {
      await apiFetch('/api/screens', {
        method: 'POST',
        body: JSON.stringify({ name: newScreenName.trim() || `Screen ${screens.length + 1}` }),
      });
      setNewScreenName('');
      await loadAll();
      setNotice('Screen created!');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateSettings = async (screenId: string, patch: Record<string, unknown>) => {
    setError('');
    try {
      await apiFetch(`/api/screens/${screenId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadAll();
      setNotice('Screen display settings saved.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleSaveItems = async (
    screenId: string,
    items: { asset_id: string; duration_seconds: number }[]
  ) => {
    setError('');
    try {
      await apiFetch(`/api/screens/${screenId}/items`, {
        method: 'PUT',
        body: JSON.stringify({ items }),
      });
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleRefreshScreen = async (screenId: string, name: string) => {
    try {
      await apiFetch(`/api/screens/${screenId}/refresh`, { method: 'POST', body: '{}' });
      setNotice(`Triggered remote refresh for "${name}". Paired TV will reload within ~30s.`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleUnpair = async (screenId: string, name: string) => {
    if (!window.confirm(`Unpair "${name}"? The TV will return to the pairing screen on its next check.`)) return;
    try {
      await apiFetch(`/api/screens/${screenId}/unpair`, { method: 'POST', body: '{}' });
      await loadAll();
      setNotice(`Unpaired "${name}".`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleDeleteScreen = async (screenId: string, name: string) => {
    if (!window.confirm(`Delete screen slot "${name}"?`)) return;
    try {
      await apiFetch(`/api/screens/${screenId}`, { method: 'DELETE' });
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const atLimit = screens.length >= screenLimit;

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
            TV Screens ({screens.length} / {screenLimit})
          </h1>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.92rem' }}>
            Assign menus, set play mode (Loop, Static Image, or Browse), configure 90° portrait rotation, and manage TVs.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/activate" className="btn btn-outline">
            <QrCode size={16} /> Pair TV by Code
          </Link>
          <a href="/tv" target="_blank" rel="noreferrer" className="btn btn-gold">
            <Tv size={16} /> Open /tv Player
          </a>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {/* Add New Screen Bar */}
      <form
        onSubmit={handleCreateScreen}
        className="card"
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 24,
          padding: 18,
        }}
      >
        <input
          type="text"
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          placeholder={
            atLimit
              ? `Maximum of ${screenLimit} screens reached`
              : 'New screen name (e.g. Main Counter, Drive-Thru, Patio Bar)'
          }
          disabled={atLimit}
          value={newScreenName}
          onChange={(e) => setNewScreenName(e.target.value)}
        />
        <button type="submit" disabled={atLimit || creating} className="btn btn-gold">
          <Plus size={16} /> {atLimit ? `Limit Reached (${screenLimit})` : creating ? 'Adding...' : 'Add Screen'}
        </button>
      </form>

      {loading ? (
        <p style={{ color: 'var(--cream-muted)' }}>Loading screens...</p>
      ) : (
        <div className="grid-2">
          {screens.map((scr) => {
            const assignedIds = new Set((scr.items || []).map((it: any) => it.asset_id));
            const availableToAdd = library.filter((a) => !assignedIds.has(a.id));

            return (
              <div key={scr.id} className="card card-gold" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <input
                      type="text"
                      defaultValue={scr.name}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && val !== scr.name) handleUpdateSettings(scr.id, { name: val });
                      }}
                      style={{
                        background: 'transparent',
                        border: '1px solid transparent',
                        color: 'var(--ivory)',
                        fontSize: '1.2rem',
                        fontWeight: 800,
                        padding: '2px 6px',
                        borderRadius: 6,
                        marginLeft: -6,
                      }}
                      title="Click to rename screen"
                    />
                    <div style={{ fontSize: '0.78rem', color: 'var(--stone)' }}>
                      Version v{scr.content_version}
                      {scr.last_seen_at && ` • Last seen ${new Date(scr.last_seen_at).toLocaleTimeString()}`}
                      {scr.platform && ` • ${scr.platform.toUpperCase()}`}
                    </div>
                  </div>

                  <div>
                    {scr.online ? (
                      <span className="badge badge-green">
                        <MonitorCheck size={12} /> Online
                      </span>
                    ) : scr.is_paired ? (
                      <span className="badge badge-amber">Paired (Idle)</span>
                    ) : (
                      <span className="badge badge-muted">Unpaired</span>
                    )}
                  </div>
                </div>

                {/* Display Controls: Loop/Browse, Portrait Rotation, Fit Mode, BG Color, Cross-Fade */}
                <div
                  style={{
                    background: 'var(--bg-walnut)',
                    border: '1px solid var(--wood-border)',
                    borderRadius: 10,
                    padding: 12,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 10,
                    fontSize: '0.82rem',
                  }}
                >
                  <div>
                    <label style={{ display: 'block', color: 'var(--cream-muted)', marginBottom: 4 }}>Play Mode</label>
                    <select
                      className="select"
                      style={{ padding: '7px 10px', fontSize: '0.84rem' }}
                      value={scr.play_mode}
                      onChange={(e) => handleUpdateSettings(scr.id, { play_mode: e.target.value })}
                    >
                      <option value="loop">Loop Mode (Auto-Play)</option>
                      <option value="static">Static Image (Single Menu)</option>
                      <option value="browse">Browse Mode (Remote Grid)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', color: 'var(--cream-muted)', marginBottom: 4 }}>
                      <RotateCw size={12} style={{ verticalAlign: 'middle' }} /> Screen Orientation
                    </label>
                    <select
                      className="select"
                      style={{ padding: '7px 10px', fontSize: '0.84rem' }}
                      value={scr.rotation}
                      onChange={(e) => handleUpdateSettings(scr.id, { rotation: Number(e.target.value) })}
                    >
                      <option value={0}>Landscape (0° Standard)</option>
                      <option value={90}>Portrait Right (90° Vertical)</option>
                      <option value={270}>Portrait Left (270° Vertical)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', color: 'var(--cream-muted)', marginBottom: 4 }}>Image / Video Fit</label>
                    <select
                      className="select"
                      style={{ padding: '7px 10px', fontSize: '0.84rem' }}
                      value={scr.fit_mode}
                      onChange={(e) => handleUpdateSettings(scr.id, { fit_mode: e.target.value })}
                    >
                      <option value="contain">Contain (Show Full Menu)</option>
                      <option value="cover">Cover (Fill Entire Bezel)</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', color: 'var(--cream-muted)', marginBottom: 4 }}>Bar Color</label>
                      <input
                        type="color"
                        value={scr.bg_color || '#0D0B09'}
                        onChange={(e) => handleUpdateSettings(scr.id, { bg_color: e.target.value })}
                        style={{
                          width: '100%',
                          height: 34,
                          border: '1px solid var(--wood-border)',
                          borderRadius: 6,
                          background: '#FFFFFF',
                          cursor: 'pointer',
                        }}
                      />
                    </div>
                    {scr.play_mode !== 'static' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateSettings(scr.id, { crossfade: !scr.crossfade })}
                        className={`btn btn-sm ${scr.crossfade ? 'btn-gold' : 'btn-outline'}`}
                        style={{ height: 34 }}
                        title="Cross-fade transition between slides"
                      >
                        <Sparkles size={13} /> {scr.crossfade ? 'Fade On' : 'Fade Off'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Assigned Menus List */}
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: 8 }}>
                    Assigned Menus ({scr.items?.length || 0})
                  </div>

                  {(scr.items || []).length === 0 ? (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 8,
                        border: '1px dashed var(--wood-border)',
                        fontSize: '0.84rem',
                        color: 'var(--stone)',
                        textAlign: 'center',
                      }}
                    >
                      No menus assigned yet. Pick a menu below to display on this TV.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {scr.items.map((it: any, idx: number) => (
                        <div
                          key={it.asset_id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '8px 10px',
                            background: '#FFFFFF',
                            border: '1px solid var(--wood-border)',
                            borderRadius: 8,
                            fontSize: '0.85rem',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {idx + 1}. {it.name}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--stone)' }}>
                              {it.kind === 'video' ? `Video (${Math.round(it.duration || 0)}s full length)` : 'Image Slide'}
                            </div>
                          </div>

                          {it.kind === 'image' && scr.play_mode !== 'static' && (
                            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', color: 'var(--cream-muted)' }}>
                              <input
                                type="number"
                                min={3}
                                max={300}
                                defaultValue={it.duration_seconds}
                                onBlur={(e) => {
                                  const nextSec = Math.min(300, Math.max(3, Number(e.target.value) || 10));
                                  const nextList = scr.items.map((row: any, rIdx: number) => ({
                                    asset_id: row.asset_id,
                                    duration_seconds: rIdx === idx ? nextSec : row.duration_seconds,
                                  }));
                                  handleSaveItems(scr.id, nextList);
                                }}
                                className="input"
                                style={{ width: 58, padding: '4px 6px', fontSize: '0.8rem' }}
                              />
                              s
                            </label>
                          )}

                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const arr = [...scr.items];
                                const [m] = arr.splice(idx, 1);
                                arr.splice(idx - 1, 0, m);
                                handleSaveItems(
                                  scr.id,
                                  arr.map((r: any) => ({ asset_id: r.asset_id, duration_seconds: r.duration_seconds }))
                                );
                              }}
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 6px' }}
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === scr.items.length - 1}
                              onClick={() => {
                                const arr = [...scr.items];
                                const [m] = arr.splice(idx, 1);
                                arr.splice(idx + 1, 0, m);
                                handleSaveItems(
                                  scr.id,
                                  arr.map((r: any) => ({ asset_id: r.asset_id, duration_seconds: r.duration_seconds }))
                                );
                              }}
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 6px' }}
                            >
                              <ArrowDown size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = scr.items
                                  .filter((r: any) => r.asset_id !== it.asset_id)
                                  .map((r: any) => ({ asset_id: r.asset_id, duration_seconds: r.duration_seconds }));
                                handleSaveItems(scr.id, nextList);
                              }}
                              className="btn btn-danger btn-sm"
                              style={{ padding: '4px 6px' }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {scr.play_mode === 'static' && (scr.items?.length || 0) > 1 && (
                    <div style={{ fontSize: '0.78rem', color: '#B45309', marginTop: 8, fontWeight: 600 }}>
                      Only top menu will be displayed.
                    </div>
                  )}

                  {/* Add Menu Dropdown */}
                  {availableToAdd.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <select
                        className="select"
                        value=""
                        onChange={(e) => {
                          const addId = e.target.value;
                          if (!addId) return;
                          const nextList = [
                            ...(scr.items || []).map((r: any) => ({
                              asset_id: r.asset_id,
                              duration_seconds: r.duration_seconds,
                            })),
                            { asset_id: addId, duration_seconds: 10 },
                          ];
                          handleSaveItems(scr.id, nextList);
                        }}
                      >
                        <option value="">+ Assign uploaded menu to {scr.name}...</option>
                        {availableToAdd.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.kind.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    paddingTop: 12,
                    borderTop: '1px solid var(--wood-border)',
                    marginTop: 'auto',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => handleRefreshScreen(scr.id, scr.name)}
                      className="btn btn-outline btn-sm"
                    >
                      <RefreshCw size={13} /> Refresh TV
                    </button>
                    {scr.is_paired && (
                      <button
                        type="button"
                        onClick={() => handleUnpair(scr.id, scr.name)}
                        className="btn btn-outline btn-sm"
                      >
                        <Unplug size={13} /> Unpair
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteScreen(scr.id, scr.name)}
                    className="btn btn-danger btn-sm"
                  >
                    <Trash2 size={13} /> Delete Slot
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
