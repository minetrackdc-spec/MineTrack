import { useEffect, useMemo, useState } from 'react';
import { Map as MapIcon, Search } from 'lucide-react';
import { faceExaminationsAPI, pegsAPI } from '../../api';
import { asList, latestExams } from '../../utils/field';
import { labelOf } from '../../utils/labels';

const card = { background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' };
const muted = { margin: 0, color: 'var(--color-stone)' };

/** PEG réels par zone, avec l'état de leur dernière inspection (aucune position inventée). */
export default function GeologistMap() {
  const [pegs, setPegs] = useState(null);
  const [exams, setExams] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    pegsAPI.list().then(({ data }) => setPegs(asList(data))).catch(() => setFailed(true));
    faceExaminationsAPI.list().then(({ data }) => setExams(latestExams(asList(data)))).catch(() => setFailed(true));
  }, []);

  const zones = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byZone = {};
    (pegs || [])
      .filter((p) => !q || `${p.peg_id} ${p.zone}`.toLowerCase().includes(q))
      .forEach((p) => { (byZone[p.zone || 'Sans zone'] ||= []).push(p); });
    return Object.entries(byZone).sort(([a], [b]) => a.localeCompare(b));
  }, [pegs, query]);

  // [texte, couleur du texte, couleur du bord]
  const ground = (peg) => {
    if (!exams) return ['Inspections non chargées', 'var(--color-stone)', 'var(--color-stone)'];
    const exam = exams.get((peg.peg_id || '').trim().toUpperCase());
    if (!exam) return ['Aucune inspection récente', 'var(--color-stone)', 'var(--color-stone)'];
    return exam.safe
      ? [`Sûr le ${exam.date}`, 'var(--color-ok-text)', 'var(--color-emerald)']
      : [`À RISQUE le ${exam.date}`, 'var(--color-err-text)', 'var(--color-ruby)'];
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <h2 style={{ color: 'var(--color-white)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <MapIcon size={28} color="var(--color-gold)" /> Carte des PEG
      </h2>

      <div style={{ position: 'relative', maxWidth: '400px' }}>
        <Search size={16} color="var(--color-stone)" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un PEG ou une zone…" aria-label="Rechercher un PEG" className="form-input" style={{ width: '100%', paddingLeft: '2.4rem' }} />
      </div>

      {failed && <p role="alert" style={{ margin: 0, color: 'var(--color-err-text)' }}>Certaines données n'ont pas pu être chargées.</p>}
      {pegs && zones.length === 0 && <p style={muted}>{query ? 'Aucun résultat.' : "Aucun PEG enregistré. Ils se créent dans l'espace Admin."}</p>}

      {zones.map(([zone, list]) => (
        <section key={zone} style={card}>
          <h3 style={{ margin: '0 0 1rem', color: 'var(--color-white)', fontSize: '1rem' }}>{zone}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))', gap: '0.75rem' }}>
            {list.map((p) => {
              const [text, color, border] = ground(p);
              return (
                <div key={p._id} style={{ padding: '1rem', background: 'var(--color-surface-soft)', borderRadius: 'var(--radius-md)', borderLeft: `4px solid ${border}` }}>
                  <strong style={{ color: 'var(--color-white)' }}>{p.peg_id}</strong>
                  <p style={{ ...muted, fontSize: '0.85rem' }}>{labelOf(p.status)}</p>
                  <p style={{ margin: '0.25rem 0 0', color, fontSize: '0.85rem', fontWeight: 600 }}>{text}</p>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
