import { useEffect, useState } from 'react';
import { FlaskConical, Search, Download, Plus } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { geologyAPI } from '../../api';
import PegInput from '../../components/PegInput';
import { asList, gradeText, isoDay } from '../../utils/field';
import { isOfflineQueued, offlineQueuedText } from '../../utils/offlineFeedback';

const GRADES = [
  ['grade_au_gt', 'Or (g/t)'],
  ['grade_cu_pct', 'Cuivre (%)'],
  ['grade_co_pct', 'Cobalt (%)'],
  ['grade_coltan_gt', 'Coltan (g/t)'],
];
const card = { background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' };
const heading = { color: 'var(--color-white)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.75rem' };
const wide = { gridColumn: '1 / -1' };

export default function GeologistSamples() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [view, setView] = useState('list'); // 'list' ou 'new'
  const [samples, setSamples] = useState(null); // null = pas encore chargé
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | done | pending
  const [busy, setBusy] = useState(false);

  const load = () => geologyAPI.list()
    .then(({ data }) => { setSamples(asList(data)); setFailed(false); })
    .catch(() => setFailed(true));

  useEffect(() => { load(); }, []);

  const all = samples || [];
  const q = search.trim().toLowerCase();
  const visible = all.filter((s) =>
    (filter === 'all' || Boolean(gradeText(s)) === (filter === 'done'))
    && (!q || `${s.sample_id} ${s.peg_id || ''}`.toLowerCase().includes(q)));
  const done = all.filter(gradeText).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const optional = (key) => (f.get(key) === '' ? null : Number(f.get(key)));
    if (Number(f.get('depth_to')) < Number(f.get('depth_from'))) {
      toast('La profondeur de fin doit être supérieure ou égale à celle de début.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await geologyAPI.create({
        sample_id: f.get('sample_id').trim(),
        peg_id: f.get('peg_id').trim(),
        date: f.get('date'),
        depth_from: Number(f.get('depth_from')),
        depth_to: Number(f.get('depth_to')),
        rock_type: f.get('rock_type').trim(),
        ...Object.fromEntries(GRADES.map(([key]) => [key, optional(key)])),
        geologist: user?.name || user?.email,
        notes: f.get('notes').trim() || null,
      });
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else { toast('Échantillon enregistré', 'success'); load(); }
      setView('list');
    } catch (err) {
      toast(err?.response?.data?.detail || "Erreur : l'échantillon n'a pas pu être enregistré", 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportSamples = async () => {
    try {
      const { downloadXlsx } = await import('../../utils/xlsx');
      downloadXlsx(`echantillons_minetrack_${isoDay()}.xlsx`, 'Echantillons', [
        { header: 'N° Lot', width: 18 }, { header: 'PEG', width: 16 }, { header: 'Roche', width: 18 },
        { header: 'De (m)', width: 10 }, { header: 'À (m)', width: 10 },
        ...GRADES.map(([, header]) => ({ header, width: 14 })),
        { header: 'Date', width: 14 },
      ], visible.map((s) => [
        s.sample_id, s.peg_id, s.rock_type, s.depth_from, s.depth_to, ...GRADES.map(([key]) => s[key]), s.date,
      ]));
      toast('Export Excel généré avec succès', 'success');
    } catch {
      toast("Erreur lors de l'export", 'error');
    }
  };

  if (view === 'new') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '800px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={heading}><FlaskConical size={24} color="var(--color-info)" /> Nouvel échantillon</h2>
          <button type="button" className="premium-button secondary" onClick={() => setView('list')}>Annuler</button>
        </div>

        <form onSubmit={handleSubmit} style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '1.25rem' }}>
          <div><label className="form-label" htmlFor="smp-id">N° de lot</label><input id="smp-id" name="sample_id" className="form-input" placeholder="Ex : LAB-2026-045" required /></div>
          <div><label className="form-label" htmlFor="smp-peg">PEG</label><PegInput id="smp-peg" name="peg_id" required /></div>
          <div><label className="form-label" htmlFor="smp-date">Date de prélèvement</label><input id="smp-date" type="date" name="date" className="form-input" defaultValue={isoDay()} max={isoDay()} required /></div>
          <div><label className="form-label" htmlFor="smp-rock">Type de roche</label><input id="smp-rock" name="rock_type" className="form-input" placeholder="Pegmatite, schiste…" required /></div>
          <div><label className="form-label" htmlFor="smp-from">Profondeur de (m)</label><input id="smp-from" type="number" name="depth_from" min="0" step="0.1" className="form-input" required /></div>
          <div><label className="form-label" htmlFor="smp-to">Profondeur à (m)</label><input id="smp-to" type="number" name="depth_to" min="0" step="0.1" className="form-input" required /></div>
          <p style={{ ...wide, margin: 0, color: 'var(--color-stone)', fontSize: '0.85rem' }}>
            Teneurs : laissez vide si le laboratoire n'a pas encore répondu.
          </p>
          {GRADES.map(([key, label]) => (
            <div key={key}><label className="form-label" htmlFor={`smp-${key}`}>{label}</label><input id={`smp-${key}`} type="number" name={key} min="0" step="0.01" className="form-input" /></div>
          ))}
          <div style={wide}><label className="form-label" htmlFor="smp-notes">Notes (couleur, minéralogie, position…)</label><textarea id="smp-notes" name="notes" className="form-textarea" rows={3} /></div>
          <button type="submit" className="premium-button" disabled={busy} style={{ ...wide, justifyContent: 'center' }}>{busy ? 'Envoi…' : 'Enregistrer'}</button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <h2 style={heading}><FlaskConical size={28} color="var(--color-info)" /> Échantillons</h2>
        <button type="button" onClick={() => setView('new')} className="premium-button"><Plus size={18} /> Nouvel échantillon</button>
      </div>

      <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 200px' }}>
            <Search size={18} color="var(--color-stone)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Lot ou PEG…" aria-label="Rechercher un échantillon" className="form-input" style={{ width: '100%', paddingLeft: '2.75rem' }} />
          </div>
          <select className="form-select" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer par résultat" style={{ width: 'auto' }}>
            <option value="all">Tous</option>
            <option value="done">Résultat reçu</option>
            <option value="pending">En attente du labo</option>
          </select>
          <button type="button" className="premium-button secondary" onClick={exportSamples} disabled={!visible.length}><Download size={16} /> Exporter</button>
        </div>

        {failed && <p role="alert" style={{ margin: 0, color: 'var(--color-err-text)' }}>Impossible de charger les échantillons.</p>}

        <div className="mt-table-wrap">
          <table className="mt-table">
            <thead><tr>{['N° Lot', 'PEG', 'Roche', 'Teneurs', 'Statut', 'Date'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {samples && visible.length === 0 && <tr><td colSpan={6} style={{ color: 'var(--color-stone)' }}>Aucun échantillon.</td></tr>}
              {visible.map((s) => {
                const grades = gradeText(s);
                return (
                  <tr key={s._id}>
                    <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{s.sample_id}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{s.peg_id || '—'}</td>
                    <td>{s.rock_type}</td>
                    <td style={{ fontWeight: 700 }}>{grades || '—'}</td>
                    <td><span className={`mt-pill ${grades ? 'mt-pill--soft-green' : 'mt-pill--soft-yellow'}`}>{grades ? 'Résultat reçu' : 'En attente'}</span></td>
                    <td>{s.date || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {samples && (
          <p style={{ margin: 0, color: 'var(--color-stone)' }}>
            Total : <strong>{all.length}</strong> · Résultats reçus : <strong>{done}</strong> · En attente : <strong>{all.length - done}</strong>
            {all.length >= 200 && ' (200 plus récents)'}
          </p>
        )}
      </div>
    </div>
  );
}
