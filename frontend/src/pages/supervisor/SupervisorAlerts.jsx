import { useEffect, useState, useCallback } from 'react';
import { Bell, BellOff, CheckCircle, Clock } from 'lucide-react';
import { equipmentPannesAPI, incidentsAPI, supervisorAPI } from '../../api';
import { BreakdownPhotoGallery } from '../../components/BreakdownPhotos';
import { useToast } from '../../contexts/ToastContext';
import { isOfflineQueued, offlineQueuedText } from '../../utils/offlineFeedback';

const LEVELS = {
  critical: { label: 'Critique', plural: 'Critiques', pill: 'mt-pill--soft-red', color: 'var(--color-ruby)' },
  warning: { label: 'Sérieuse', plural: 'Sérieuses', pill: 'mt-pill--soft-yellow', color: 'var(--color-gold)' },
  info: { label: 'Mineure', plural: 'Mineures', pill: 'mt-pill--soft-green', color: 'var(--color-emerald)' },
};
const ORDER = Object.keys(LEVELS);
// Gravité enregistrée -> niveau affiché. Une gravité inconnue n'est jamais classée « mineure ».
const LEVEL_OF = { critical: 'critical', low: 'info' };

function playSiren() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    let t = ctx.currentTime;
    [880, 660, 880, 660].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.start(t);
      osc.stop(t + 0.4);
      t += 0.45;
    });
  } catch { /* son bloqué par le navigateur avant la première interaction */ }
}

// Alertes « vues » sur cet appareil : la sirène s'arrête, l'alerte reste affichée jusqu'à sa clôture.
const SEEN_KEY = 'minetrack_acked_alerts';
function loadSeen() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); } catch { return {}; }
}

function AlertBreakdownPhotos({ id }) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    equipmentPannesAPI.get(id).then(({ data }) => {
      const photos = data.photos?.length ? data.photos : data.photo ? [data.photo] : [];
      if (active) setResult({ photos });
    }).catch(() => {
      if (active) setResult({ error: true });
    });
    return () => { active = false; };
  }, [id]);

  if (!result) return <p role="status">Chargement des photos…</p>;
  if (result.error) return <p role="status">Impossible de charger les photos.</p>;
  return result.photos.length > 0 && <BreakdownPhotoGallery photos={result.photos} />;
}

const toAlert = (item, type) => ({
  id: item._id,
  type,
  level: type === 'panne' ? 'warning' : LEVEL_OF[item.severity] || 'warning',
  at: item.created_at || '',
  title: item.title || `Panne — ${item.equipment_id || ''}`,
  location: item.location || item.equipment_id || '—',
  person: item.reported_by || '—',
  detail: item.description || '—',
});

export default function SupervisorAlerts() {
  const { toast } = useToast();
  const [alerts, setAlerts] = useState(null); // null = jamais chargées
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState(null); // null = toutes
  const [seen, setSeen] = useState(loadSeen);
  const [expanded, setExpanded] = useState(null);
  const [closing, setClosing] = useState(null);

  const fetchAlerts = useCallback(() => supervisorAPI.alerts()
    .then(({ data }) => {
      const list = [
        ...(data.incidents || []).map((i) => toAlert(i, 'incident')),
        ...(data.pannes || []).map((p) => toAlert(p, 'panne')),
      ].sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || b.at.localeCompare(a.at));
      setAlerts(list);
      setFailed(false);
      const known = loadSeen();
      if (list.some((a) => a.level === 'critical' && !known[a.id])) playSiren();
    })
    .catch(() => setFailed(true)), []);

  useEffect(() => {
    fetchAlerts();
    const timer = setInterval(fetchAlerts, 15000);
    return () => clearInterval(timer);
  }, [fetchAlerts]);

  const markSeen = (alert) => {
    const next = { ...seen, [alert.id]: true };
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* navigation privée : non mémorisé */ }
  };

  const closeAlert = async (alert) => {
    if (!window.confirm(`Clore « ${alert.title} » pour tout le monde ? À faire seulement quand le problème est réglé.`)) return;
    setClosing(alert.id);
    try {
      const res = alert.type === 'panne'
        ? await equipmentPannesAPI.update(alert.id, { status: 'resolved' })
        : await incidentsAPI.update(alert.id, { status: 'closed' });
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else {
        toast('Alerte close', 'success');
        setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
      }
    } catch (err) {
      toast(err?.response?.data?.detail || "L'alerte n'a pas pu être close", 'error');
    } finally {
      setClosing(null);
    }
  };

  const all = alerts || [];
  const visible = filter ? all.filter((a) => a.level === filter) : all;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ padding: '0.5rem', background: 'rgba(239,68,68,0.1)', borderRadius: 'var(--radius-md)', color: 'var(--color-ruby)' }}>
          <Bell size={24} />
        </div>
        <div>
          <h2 style={{ margin: 0, color: 'var(--color-white)', fontWeight: 800 }}>Gestion des alertes</h2>
          <p style={{ margin: 0, color: 'var(--color-stone)', fontSize: '0.85rem' }}>
            {alerts ? `${all.length} alerte(s) ouverte(s)` : 'Chargement'} · actualisation toutes les 15 s
          </p>
        </div>
      </div>

      {failed && (
        <p role="alert" className="mt-card" style={{ margin: 0, color: 'var(--color-err-text)' }}>
          Impossible d'actualiser les alertes.{alerts ? ' La liste affichée peut être dépassée.' : ' Vérifiez la connexion.'}
        </p>
      )}

      {/* Compteurs : un appui filtre la liste */}
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        {ORDER.map((level) => (
          <button key={level} type="button" aria-pressed={filter === level} onClick={() => setFilter(filter === level ? null : level)}
            className="mt-card" style={{ flex: 1, minWidth: 0, margin: 0, padding: '0.75rem 0.5rem', textAlign: 'center', cursor: 'pointer', border: `2px solid ${filter === level ? LEVELS[level].color : 'transparent'}` }}>
            <span style={{ display: 'block', fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-white)' }}>
              {alerts ? all.filter((a) => a.level === level).length : '—'}
            </span>
            <span className={`mt-pill ${LEVELS[level].pill}`}>{LEVELS[level].plural}</span>
          </button>
        ))}
      </div>

      {alerts && visible.length === 0 && (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--color-stone)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--color-rock-3)' }}>
          <CheckCircle size={40} color="var(--color-emerald)" style={{ marginBottom: '1rem' }} />
          <p style={{ margin: 0, fontWeight: 600 }}>Aucune alerte ouverte{filter ? ' à ce niveau' : ''}</p>
        </div>
      )}

      {visible.map((a) => (
        <section key={a.id} className="mt-card" style={{ margin: 0, borderLeft: `4px solid ${LEVELS[a.level].color}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
            <span className={`mt-pill ${LEVELS[a.level].pill}`}>{LEVELS[a.level].label}</span>
            <span style={{ color: 'var(--color-stone)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <Clock size={13} /> {a.at ? new Date(a.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
            </span>
          </div>
          <h3 style={{ margin: '0 0 0.35rem 0', color: 'var(--color-white)', fontWeight: 700, fontSize: '1rem' }}>{a.title}</h3>
          <p style={{ margin: 0, color: 'var(--color-stone)', fontSize: '0.85rem', overflowWrap: 'anywhere' }}>👤 {a.person} · 📍 {a.location}</p>

          {expanded === a.id && (
            <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-rock-3)' }}>
              <p style={{ margin: 0, color: 'var(--color-chalk)', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{a.detail}</p>
              {a.type === 'panne' && <AlertBreakdownPhotos key={a.id} id={a.id} />}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem' }}>
            <button type="button" className="mt-btn" disabled={closing === a.id} onClick={() => closeAlert(a)}>
              <CheckCircle size={16} /> Clore
            </button>
            <button type="button" className="mt-btn mt-btn--ghost" onClick={() => setExpanded(expanded === a.id ? null : a.id)}>
              {expanded === a.id ? 'Fermer' : 'Détails'}
            </button>
            {a.level === 'critical' && !seen[a.id] && (
              <button type="button" className="mt-btn mt-btn--ghost" onClick={() => markSeen(a)}>
                <BellOff size={16} /> Vu, couper la sirène
              </button>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
