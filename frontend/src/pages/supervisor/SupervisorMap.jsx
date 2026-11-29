import { useEffect, useMemo, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { pegsAPI, dashboardAPI } from '../../api';
import PageHero from '../../components/PageHero';

const asList = (data) => (Array.isArray(data) ? data : data?.items || []);

function tone(pct, status) {
  if (status === 'completed' || pct >= 100) return { label: 'Terminé', cls: 'mt-pill--soft-green', color: '#10B981' };
  if (pct == null) return { label: status === 'pending' ? 'En attente' : 'Sans avancement', cls: 'mt-pill--soft-gray', color: '#8B8E95' };
  return { label: status === 'pending' ? 'En attente' : 'En cours', cls: 'mt-pill--soft-gray', color: '#3B82F6' };
}

const pegKey = (peg) => peg.id || peg._id;
const cardId = (peg) => `peg-${pegKey(peg)}`;
const hasCoordinates = ({ coordinates: c }) => Number.isFinite(c?.lat) && Number.isFinite(c?.lng)
  && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180;

function PegPlot({ pegs }) {
  const located = pegs.filter(hasCoordinates);
  if (!located.length) return <p className="mt-empty">Aucun PEG affiché ne possède de coordonnées GPS.</p>;

  const latitudes = located.map(({ coordinates }) => coordinates.lat);
  const longitudes = located.map(({ coordinates }) => coordinates.lng);
  const south = Math.min(...latitudes);
  const north = Math.max(...latitudes);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);

  return (
    <section className="mt-card" aria-label="Plan des PEG géolocalisés">
      <h2>Positions GPS</h2>
      <p>{located.length} sur {pegs.length} PEG affichés · Nord en haut · Échelle non uniforme</p>
      <div style={{ position: 'relative', minHeight: '16rem', background: 'var(--color-surface-soft)', borderRadius: 14 }}>
        {located.map((peg) => {
          const { lat, lng } = peg.coordinates;
          const top = north === south ? 50 : 8 + 84 * (north - lat) / (north - south);
          const left = east === west ? 50 : 8 + 84 * (lng - west) / (east - west);
          return (
            <a key={pegKey(peg)} href={`#${cardId(peg)}`} className="btn btn-secondary"
              title={`${peg.peg_id} (${lat}, ${lng})`} aria-label={`Voir le PEG ${peg.peg_id}`}
              style={{ position: 'absolute', top: `${top}%`, left: `${left}%`, transform: 'translate(-50%, -50%)', padding: '0.45rem' }}>
              <MapPin size={18} aria-hidden="true" />
            </a>
          );
        })}
      </div>
    </section>
  );
}

export default function SupervisorMap() {
  const [pegs, setPegs] = useState([]);
  const [progress, setProgress] = useState({});
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [pegError, setPegError] = useState(false);
  const [progressState, setProgressState] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    pegsAPI.list()
      .then(({ data }) => { if (active) setPegs(asList(data)); })
      .catch(() => { if (active) setPegError(true); })
      .finally(() => { if (active) setLoading(false); });
    dashboardAPI.charts()
      .then(({ data }) => {
        if (!active) return;
        setProgress(Object.fromEntries((data?.peg_progress || []).map((x) => [x.peg_id, x.progress])));
        setProgressState('ready');
      })
      .catch(() => { if (active) setProgressState('error'); });
    return () => { active = false; };
  }, [attempt]);

  function retry() {
    setLoading(true);
    setPegError(false);
    setProgressState('loading');
    setAttempt((previous) => previous + 1);
  }

  const zones = useMemo(() => {
    const term = q.trim().toLowerCase();
    const m = new Map();
    pegs
      .filter((p) => !term || `${p.peg_id} ${p.zone}`.toLowerCase().includes(term))
      .forEach((p) => {
        const zone = p.zone || 'Sans zone';
        if (!m.has(zone)) m.set(zone, []);
        m.get(zone).push(p);
      });
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [pegs, q]);

  return (
    <div>
      <PageHero title="Carte des PEG" subtitle="avancement par zone" />
      <div className="mt-body mt-page mt-form">
        <section className="mt-card">
          <div style={{ position: 'relative' }}>
            <Search size={17} color="var(--color-stone)" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un PEG ou une zone…" aria-label="Rechercher un PEG ou une zone" style={{ paddingLeft: '2.4rem' }} />
          </div>
        </section>

        {loading && <p className="mt-empty">Chargement…</p>}
        {(pegError || progressState === 'error') && (
          <section className="mt-card" role="alert">
            <p>{pegError ? 'Impossible de charger les PEG.' : 'Impossible de charger l’avancement.'}</p>
            <button className="btn btn-secondary" type="button" onClick={retry}>Réessayer</button>
          </section>
        )}
        {!loading && !pegError && zones.length === 0 && (
          <section className="mt-card"><p className="mt-empty">{pegs.length
            ? 'Aucun PEG ne correspond à la recherche.'
            : 'Aucun PEG enregistré. Ils se créent dans l’espace Admin (Pegs & Zones).'}</p></section>
        )}

        {zones.length > 0 && <PegPlot pegs={zones.flatMap(([, list]) => list)} />}
        {zones.map(([zone, list]) => (
          <section key={zone} className="mt-card">
            <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <MapPin size={17} /> {zone} <span className="mt-pill mt-pill--soft-gray">{list.length} PEG</span>
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))', gap: '0.6rem' }}>
              {list.map((p) => {
                const value = progressState === 'ready' && Object.hasOwn(progress, p.peg_id) ? progress[p.peg_id] : null;
                const pct = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
                const tn = tone(pct, p.status);
                return (
                  <div id={cardId(p)} tabIndex={-1} key={pegKey(p)} style={{ padding: '0.75rem 0.85rem', borderRadius: 14, background: 'var(--color-surface-soft)', borderLeft: `4px solid ${tn.color}` }}>
                    <strong style={{ display: 'block', fontWeight: 600 }}>{p.peg_id}</strong>
                    <span className={`mt-pill ${tn.cls}`} style={{ marginTop: 6 }}>{progressState === 'loading' && p.status !== 'completed'
                      ? 'Chargement de l’avancement…' : progressState === 'error' && p.status !== 'completed' ? 'Avancement indisponible' : tn.label}</span>
                    {pct != null && (
                      <>
                        <div className="mt-bar" style={{ marginTop: 8 }}><i style={{ width: `${Math.min(100, pct)}%`, background: tn.color }} /></div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-stone)' }}>{pct} %</span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
