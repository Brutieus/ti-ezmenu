import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Edit3,
  Check,
  X,
  Trash2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Film,
  Image as ImageIcon,
  Wand2,
  Terminal,
  Maximize2,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch, formatBytes } from '../lib/api';
import { precheckMediaFile, resizeImageTo1920, PrecheckResult } from '../lib/media-precheck';
import { useAuth } from '../context/AuthContext';

export interface MenuAsset {
  id: string;
  name: string;
  kind: 'image' | 'video';
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  fps: number | null;
  codec: string | null;
  warnings: string[];
  media_url: string;
  version: number;
  created_at: string;
}

export function LibraryPage() {
  const { user, refreshAuth } = useAuth();
  const [assets, setAssets] = useState<MenuAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [menuName, setMenuName] = useState('');
  const [precheck, setPrecheck] = useState<PrecheckResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStep, setUploadStep] = useState('');
  const [resizing, setResizing] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [showFfmpegGuide, setShowFfmpegGuide] = useState(false);

  // Rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // Player modal state (single menu or full playlist!)
  const [playerIndex, setPlayerIndex] = useState<number | null>(null);
  const [playlistPlaying, setPlaylistPlaying] = useState(false);
  const [imageSlideSec, setImageSlideSec] = useState(8);
  const [slideCountdown, setSlideCountdown] = useState(8);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);

  const loadAssets = useCallback(async () => {
    try {
      const res = await apiFetch<{ assets: MenuAsset[] }>('/api/assets');
      setAssets(res.assets || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  // Auto-advance timer when previewing images in Play All / Slideshow mode
  useEffect(() => {
    if (playerIndex === null || !playlistPlaying) return;
    const current = assets[playerIndex];
    if (!current || current.kind === 'video') return;

    setSlideCountdown(imageSlideSec);
    const tick = window.setInterval(() => {
      setSlideCountdown((prev) => {
        if (prev <= 1) {
          setPlayerIndex((idx) => (idx === null ? null : (idx + 1) % assets.length));
          return imageSlideSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [playerIndex, playlistPlaying, imageSlideSec, assets]);

  const handleSelectFile = async (file: File | null, replaceId: string | null = null) => {
    setError('');
    setNotice('');
    setReplaceTargetId(replaceId);
    if (!file) {
      setSelectedFile(null);
      setPrecheck(null);
      return;
    }

    setSelectedFile(file);
    const defaultTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    if (!replaceId) setMenuName(defaultTitle);

    const check = await precheckMediaFile(file);
    setPrecheck(check);
  };

  const handleAutoResize = async () => {
    if (!selectedFile) return;
    setResizing(true);
    setError('');
    try {
      const { file: shrunk, width, height } = await resizeImageTo1920(selectedFile);
      setSelectedFile(shrunk);
      setPrecheck({
        valid: true,
        kind: 'image',
        width,
        height,
        warnings: [],
        needsAutoResizeOffer: false,
        mustResize: false,
      });
      setNotice(`Resized to ${width}×${height} (${formatBytes(shrunk.size)}) — ready to upload!`);
    } catch (e: any) {
      setError(e.message || 'Auto-resize failed.');
    } finally {
      setResizing(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !precheck?.valid) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      setUploadStep('1/3 Initializing upload...');
      const initRes = await apiFetch<{ id: string; upload_url: string; finalize_url: string }>('/api/assets/init', {
        method: 'POST',
        body: JSON.stringify({
          name: menuName.trim() || selectedFile.name,
          mime: selectedFile.type || (precheck.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          size: selectedFile.size,
          replace_asset_id: replaceTargetId || undefined,
        }),
      });

      setUploadStep(`2/3 Streaming ${formatBytes(selectedFile.size)} to R2...`);
      const putRes = await fetch(initRes.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': selectedFile.type || 'application/octet-stream' },
        body: selectedFile,
        credentials: 'include',
      });
      if (!putRes.ok) {
        const errBody: any = await putRes.json().catch(() => ({}));
        throw new Error(errBody.error || 'Upload stream failed.');
      }

      setUploadStep('3/3 Verifying magic bytes, dimensions & codec...');
      await apiFetch(initRes.finalize_url, {
        method: 'POST',
        body: JSON.stringify({ replace_asset_id: replaceTargetId || undefined }),
      });

      setSelectedFile(null);
      setPrecheck(null);
      setMenuName('');
      setReplaceTargetId(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await Promise.all([loadAssets(), refreshAuth()]);
      setNotice(replaceTargetId ? 'Menu file replaced and screens notified!' : 'Menu uploaded and ready to play!');
    } catch (e: any) {
      setError(e.message || 'Upload failed.');
    } finally {
      setUploading(false);
      setUploadStep('');
    }
  };

  const handleSaveRename = async (id: string) => {
    if (!editingName.trim()) return;
    try {
      await apiFetch(`/api/assets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingName }),
      });
      setEditingId(null);
      await loadAssets();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= assets.length) return;
    const next = [...assets];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setAssets(next);
    await apiFetch('/api/assets/reorder', {
      method: 'POST',
      body: JSON.stringify({ ordered_ids: next.map((a) => a.id) }),
    }).catch((e) => setError(e.message));
  };

  const handleDelete = async (asset: MenuAsset) => {
    if (!window.confirm(`Delete menu "${asset.name}" permanently? It will also be removed from any TV screens.`)) {
      return;
    }
    try {
      await apiFetch(`/api/assets/${asset.id}`, { method: 'DELETE' });
      await Promise.all([loadAssets(), refreshAuth()]);
      setNotice(`Deleted "${asset.name}".`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const activePlayerAsset = playerIndex !== null ? assets[playerIndex] : null;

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
          <h1 style={{ margin: '0 0 4px', fontSize: '1.85rem' }}>Menu Library & Playback</h1>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.92rem' }}>
            Upload PNG/JPEG menu images (≤10 MB) or 1080p30 H.264 MP4 videos (≤95 MB), name them, and play them instantly.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {assets.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPlayerIndex(0);
                setPlaylistPlaying(true);
              }}
              className="btn btn-gold"
            >
              <Play size={16} /> Play All Menus ({assets.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFfmpegGuide((s) => !s)}
            className="btn btn-outline btn-sm"
          >
            <Terminal size={15} /> Video Export Guide
          </button>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            className="btn btn-outline btn-sm"
          >
            {viewMode === 'grid' ? 'List View' : 'Grid View'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {/* Video Export Guide Collapsible (Exact ffmpeg command & bitrate table from Build Plan) */}
      {showFfmpegGuide && (
        <div className="card" style={{ marginBottom: 22, background: '#F8F9FB' }}>
          <h3 style={{ marginTop: 0, fontSize: '1.05rem', color: 'var(--ink-strong)' }}>
            Recommended 1080p30 H.264 MP4 Export Settings (The average TV is 1920×1080 @ 30 fps)
          </h3>
          <pre
            style={{
              background: '#1E2228',
              border: '1px solid #2E343D',
              borderRadius: 8,
              padding: 12,
              overflowX: 'auto',
              fontSize: '0.82rem',
              color: '#F8FAFC',
            }}
          >
            {`ffmpeg -i in.mov -vf "scale='min(1920,iw)':-2,fps=30" -c:v libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -preset slow -crf 23 -maxrate 6M -bufsize 12M -c:a aac -b:a 128k -movflags +faststart out.mp4`}
          </pre>
          <div className="grid-3" style={{ fontSize: '0.84rem', color: 'var(--cream-muted)', marginTop: 10 }}>
            <div>
              <strong>4 Mbps total bitrate:</strong> fits ~3 min in 95 MB
            </div>
            <div>
              <strong>6 Mbps (recommended):</strong> fits ~2 min 5s in 95 MB
            </div>
            <div>
              <strong>8 Mbps (ceiling):</strong> fits ~95 seconds in 95 MB
            </div>
          </div>
        </div>
      )}

      {/* Upload & Name Menu Card */}
      <div className="card card-gold" style={{ marginBottom: 28 }}>
        <form onSubmit={handleUpload}>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleSelectFile(f, replaceTargetId);
            }}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: '2px dashed #E5B526',
              borderRadius: 14,
              padding: '28px 20px',
              textAlign: 'center',
              background: '#FFFDF5',
              cursor: 'pointer',
              marginBottom: selectedFile ? 18 : 0,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/mp4"
              style={{ display: 'none' }}
              onClick={(e) => {
                e.currentTarget.value = '';
              }}
              onChange={(e) => handleSelectFile(e.target.files?.[0] || null, replaceTargetId)}
            />
            <UploadCloud size={32} color="var(--gold-bright)" style={{ marginBottom: 6 }} />
            <div style={{ fontWeight: 700, fontSize: '1.03rem' }}>
              {replaceTargetId
                ? 'Choose Replacement Image or Video File'
                : 'Click or Drag & Drop a Menu Image or Video'}
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--cream-muted)', marginTop: 4 }}>
              Images: PNG or JPEG up to <strong>10 MB</strong> (1920×1080 ideal, max 4096 px) • Videos: H.264 MP4 up to{' '}
              <strong>95 MB</strong> (max 1920×1080 or 1080×1920 @ 30 fps)
            </div>
          </div>

          {selectedFile && (
            <div
              style={{
                background: 'var(--bg-walnut)',
                border: '1px solid var(--wood-border)',
                borderRadius: 12,
                padding: 18,
              }}
            >
              <div className="grid-2" style={{ alignItems: 'end' }}>
                {!replaceTargetId ? (
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="menuTitle">Menu Display Name</label>
                    <input
                      id="menuTitle"
                      type="text"
                      required
                      className="input"
                      placeholder="e.g. Breakfast Board, Happy Hour Drinks, Burger Promo Video"
                      value={menuName}
                      onChange={(e) => setMenuName(e.target.value)}
                    />
                  </div>
                ) : (
                  <div style={{ fontSize: '0.9rem', color: 'var(--gold-bright)', fontWeight: 600 }}>
                    Replacing media for existing menu (new immutable CDN key will be issued).
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  {precheck?.needsAutoResizeOffer && (
                    <button
                      type="button"
                      onClick={handleAutoResize}
                      disabled={resizing}
                      className="btn btn-outline"
                    >
                      <Wand2 size={16} color="var(--gold-bright)" />
                      {resizing ? 'Resizing...' : 'Auto-Resize to TV Size'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectFile(null, null)}
                    className="btn btn-ghost"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading || !precheck?.valid || !user?.email_verified_at}
                    className="btn btn-gold"
                  >
                    <UploadCloud size={16} />
                    {uploading ? uploadStep || 'Uploading...' : replaceTargetId ? 'Upload Replacement' : 'Upload Menu'}
                  </button>
                </div>
              </div>

              <div style={{ marginTop: 12, fontSize: '0.84rem', color: 'var(--cream-muted)' }}>
                Selected: <strong>{selectedFile.name}</strong> ({formatBytes(selectedFile.size)})
                {precheck?.width && precheck?.height && (
                  <>
                    {' '}
                    • <strong>{precheck.width}×{precheck.height} px</strong>
                  </>
                )}
                {precheck?.duration ? (
                  <>
                    {' '}
                    • <strong>{precheck.duration.toFixed(1)}s</strong>
                  </>
                ) : null}
              </div>

              {precheck && !precheck.valid && precheck.error && (
                <div className="alert alert-error" style={{ marginTop: 12, marginBottom: 0 }}>
                  {precheck.error}
                </div>
              )}

              {!user?.email_verified_at && (
                <div className="alert alert-warn" style={{ marginTop: 12, marginBottom: 0 }}>
                  <AlertTriangle size={16} /> Please verify your email address (using the banner above) to enable the Upload Menu button.
                </div>
              )}

              {precheck?.warnings?.map((w, i) => (
                <div
                  key={`${selectedFile.name}-${selectedFile.size}-${i}`}
                  className="alert alert-warn alert-flash"
                  style={{ marginTop: 12, marginBottom: 0 }}
                >
                  <AlertTriangle size={16} /> {w}
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Uploaded Menus Grid / List */}
      {loading ? (
        <p style={{ color: 'var(--cream-muted)' }}>Loading your menus...</p>
      ) : assets.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <Film size={40} color="var(--stone)" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Menus Uploaded Yet</h3>
          <p style={{ margin: 0, color: 'var(--cream-muted)', fontSize: '0.92rem' }}>
            Upload your first PNG, JPEG, or H.264 MP4 menu above to name it, preview playback, and send it to your TVs.
          </p>
        </div>
      ) : (
        <div
          style={
            viewMode === 'grid'
              ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 20 }
              : { display: 'flex', flexDirection: 'column', gap: 12 }
          }
        >
          {assets.map((asset, idx) => (
            <div
              key={asset.id}
              className="card"
              style={{
                padding: 16,
                display: viewMode === 'list' ? 'flex' : 'block',
                alignItems: 'center',
                gap: 18,
              }}
            >
              {/* Thumbnail + Play Trigger */}
              <div
                onClick={() => {
                  setPlayerIndex(idx);
                  setPlaylistPlaying(false);
                }}
                style={{
                  position: 'relative',
                  width: viewMode === 'list' ? 180 : '100%',
                  aspectRatio: '16 / 9',
                  background: '#080605',
                  borderRadius: 10,
                  overflow: 'hidden',
                  border: '1px solid var(--wood-border)',
                  cursor: 'pointer',
                  marginBottom: viewMode === 'list' ? 0 : 12,
                  flexShrink: 0,
                }}
              >
                {asset.kind === 'image' ? (
                  <img
                    src={asset.media_url}
                    alt={asset.name}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <video
                    src={asset.media_url}
                    muted
                    playsInline
                    preload="metadata"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                )}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(180deg, transparent 45%, rgba(0,0,0,0.78))',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    padding: 10,
                  }}
                >
                  <span className="badge badge-gold">
                    {asset.kind === 'video' ? <Film size={12} /> : <ImageIcon size={12} />}
                    {asset.kind === 'video'
                      ? `Video • ${asset.duration ? `${Math.round(asset.duration)}s` : 'MP4'}`
                      : 'Image'}
                  </span>
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: 'var(--gold)',
                      color: '#14100b',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                    title="Play Menu"
                  >
                    <Play size={16} fill="currentColor" />
                  </span>
                </div>
              </div>

              {/* Name & Details */}
              <div style={{ flex: 1, minWidth: 0 }}>
                {editingId === asset.id ? (
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    <input
                      type="text"
                      className="input"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      autoFocus
                    />
                    <button type="button" onClick={() => handleSaveRename(asset.id)} className="btn btn-gold btn-sm">
                      <Check size={14} />
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="btn btn-outline btn-sm">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    <strong
                      style={{
                        fontSize: '1rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {asset.name}
                    </strong>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(asset.id);
                        setEditingName(asset.name);
                      }}
                      className="btn btn-ghost btn-sm"
                      title="Rename menu"
                    >
                      <Edit3 size={14} />
                    </button>
                  </div>
                )}

                <div style={{ fontSize: '0.8rem', color: 'var(--stone)', marginBottom: 10 }}>
                  {asset.width && asset.height ? `${asset.width}×${asset.height}` : asset.mime} •{' '}
                  {formatBytes(asset.size)}
                  {asset.fps ? ` • ${asset.fps} fps` : ''}
                  {asset.codec ? ` • ${asset.codec}` : ''}
                </div>

                {asset.warnings?.length > 0 && (
                  <div style={{ fontSize: '0.76rem', color: '#B45309', fontWeight: 600, marginBottom: 10 }}>
                    ⚠ {asset.warnings[0]}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerIndex(idx);
                      setPlaylistPlaying(false);
                    }}
                    className="btn btn-gold btn-sm"
                  >
                    <Play size={13} /> Play
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplaceTargetId(asset.id);
                      fileInputRef.current?.click();
                    }}
                    className="btn btn-outline btn-sm"
                    title="Replace file"
                  >
                    <RefreshCw size={13} /> Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    className="btn btn-outline btn-sm"
                    title="Move earlier"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === assets.length - 1}
                    className="btn btn-outline btn-sm"
                    title="Move later"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(asset)}
                    className="btn btn-danger btn-sm"
                    title="Delete menu"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Image & Video Menu Playback Modal */}
      {activePlayerAsset && playerIndex !== null && (
        <div className="modal-backdrop" onClick={() => setPlayerIndex(null)}>
          <div ref={modalCardRef} className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                marginBottom: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{activePlayerAsset.name}</h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--cream-muted)' }}>
                  Menu {playerIndex + 1} of {assets.length} • {activePlayerAsset.width}×{activePlayerAsset.height} •{' '}
                  {formatBytes(activePlayerAsset.size)}
                  {activePlayerAsset.kind === 'image' && playlistPlaying && ` • Next slide in ${slideCountdown}s`}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {activePlayerAsset.kind === 'image' && assets.length > 1 && (
                  <label style={{ fontSize: '0.8rem', color: 'var(--cream-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    Slide sec:
                    <input
                      type="number"
                      min={3}
                      max={300}
                      value={imageSlideSec}
                      onChange={(e) => setImageSlideSec(Math.max(3, Number(e.target.value) || 8))}
                      className="input"
                      style={{ width: 68, padding: '4px 8px' }}
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => modalCardRef.current?.requestFullscreen?.()}
                  className="btn btn-outline btn-sm"
                >
                  <Maximize2 size={14} /> Fullscreen
                </button>
                <button type="button" onClick={() => setPlayerIndex(null)} className="btn btn-outline btn-sm">
                  <X size={15} /> Close
                </button>
              </div>
            </div>

            <div
              style={{
                background: '#050404',
                borderRadius: 12,
                border: '1px solid var(--wood-border)',
                aspectRatio: '16 / 9',
                display: 'grid',
                placeItems: 'center',
                overflow: 'hidden',
              }}
            >
              {activePlayerAsset.kind === 'image' ? (
                <img
                  key={activePlayerAsset.media_url}
                  src={activePlayerAsset.media_url}
                  alt={activePlayerAsset.name}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <video
                  key={activePlayerAsset.media_url}
                  src={activePlayerAsset.media_url}
                  controls
                  autoPlay
                  loop={!playlistPlaying || assets.length === 1}
                  onEnded={() => {
                    if (playlistPlaying && assets.length > 1) {
                      setPlayerIndex((idx) => (idx === null ? null : (idx + 1) % assets.length));
                    }
                  }}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              )}
            </div>

            {assets.length > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 10,
                  marginTop: 14,
                }}
              >
                <button
                  type="button"
                  onClick={() => setPlayerIndex((playerIndex - 1 + assets.length) % assets.length)}
                  className="btn btn-outline btn-sm"
                >
                  <SkipBack size={15} /> Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPlaylistPlaying((p) => !p)}
                  className="btn btn-gold btn-sm"
                >
                  {playlistPlaying ? (
                    <>
                      <Pause size={15} /> Pause Slideshow
                    </>
                  ) : (
                    <>
                      <Play size={15} /> Auto-Play Loop
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerIndex((playerIndex + 1) % assets.length)}
                  className="btn btn-outline btn-sm"
                >
                  Next <SkipForward size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
