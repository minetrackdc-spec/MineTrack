import { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle, Clock, AlertTriangle } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { hseChecklistsAPI } from '../../api';
import PegInput from '../../components/PegInput';
import { asList, currentShift, gasAlerts, isoDay } from '../../utils/field';
import { isOfflineQueued, offlineQueuedText } from '../../utils/offlineFeedback';

const STATUS = {
  pending: { label: 'En attente de validation', color: 'var(--color-gold)', pill: 'mt-pill--soft-yellow' },
  approved: { label: 'Validée par le superviseur', color: 'var(--color-emerald)', pill: 'mt-pill--soft-green' },
  rejected: { label: 'Rejetée — à refaire', color: 'var(--color-ruby)', pill: 'mt-pill--soft-red' },
};
const GAS_FIELDS = [['gas_ch4', 'CH4 (%)', '0.1'], ['gas_co', 'CO (ppm)', '1'], ['gas_o2', 'O2 (%)', '0.1']];
const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/** Declaration « Face Safe » : enregistree sur le serveur, validee par le superviseur. */
export default function MinerHSE() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [gas, setGas] = useState({ gas_ch4: '', gas_co: '', gas_o2: '' });
  const danger = gasAlerts(gas); // non vide : la zone ne peut pas être certifiée sûre

  const loadHistory = () => hseChecklistsAPI.list()
    .then(({ data }) => {
      setHistory(asList(data).filter((d) => d.created_by === user?.email).slice(0, 5));
    })
    .catch(() => {});

  useEffect(() => { loadHistory(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      const res = await hseChecklistsAPI.create({
        peg_id: f.get('peg_id').trim(),
        shift: f.get('shift'),
        date: isoDay(),
        shift_boss: f.get('shift_boss'),
        pic: f.get('pic') || user?.name || null,
        gas_ch4: num(gas.gas_ch4),
        gas_co: num(gas.gas_co),
        gas_o2: num(gas.gas_o2),
        reentry_minutes: num(f.get('reentry_minutes')),
        face_safe: f.get('face_safe') === 'on' && !danger.length,
        ventilation_ok: f.get('ventilation_ok') === 'on',
        gas_checked: true, // les trois relevés sont obligatoires
        water_sprayed: f.get('water_sprayed') === 'on',
        supports_ok: f.get('supports_ok') === 'on',
        notes: f.get('notes') || null,
      });
      if (danger.length) toast('Gaz hors limites : zone NON certifiée. N\'entrez pas et prévenez votre chef de poste.', 'error', 15000);
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else { toast('Déclaration HSE envoyée au superviseur', 'success'); loadHistory(); }
      e.target.reset();
      setGas({ gas_ch4: '', gas_co: '', gas_o2: '' });
    } catch (err) {
      toast(err?.response?.data?.detail || "Échec de l'envoi de la déclaration", 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <div style={{ padding: '0.5rem', background: 'rgba(16, 185, 129, 0.1)', borderRadius: 'var(--radius-md)', color: 'var(--color-emerald)' }}>
          <ShieldCheck size={24} />
        </div>
        <h3 style={{ margin: 0, color: 'var(--color-white)', fontWeight: 700 }}>Déclaration HSE — Face Safe</h3>
      </div>

      <div style={{ background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="mt-stack-on-phone" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="hse-peg">PEG / Front</label>
              <PegInput id="hse-peg" name="peg_id" required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="hse-shift">Shift</label>
              <select id="hse-shift" name="shift" className="form-select" defaultValue={currentShift()}>
                <option value="day">Jour</option>
                <option value="night">Nuit</option>
              </select>
            </div>
          </div>

          <div className="mt-stack-on-phone" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="hse-boss">Shift boss</label>
              <input id="hse-boss" type="text" name="shift_boss" className="form-input" placeholder="Nom du chef de poste" required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="hse-pic">PIC (personne responsable)</label>
              <input id="hse-pic" type="text" name="pic" className="form-input" placeholder={user?.name || 'Votre nom'} />
            </div>
          </div>

          <div>
            <span className="form-label" style={{ marginBottom: '0.5rem', display: 'block' }}>Relevés gaz (GDI)</span>
            <div className="mt-stack-on-phone" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
              {GAS_FIELDS.map(([key, label, step]) => (
                <div key={key}>
                  <label className="form-label" htmlFor={key} style={{ fontSize: '0.75rem' }}>{label}</label>
                  <input id={key} type="number" inputMode="decimal" step={step} min="0" className="form-input" placeholder="Valeur lue" required
                    value={gas[key]} onChange={(e) => setGas({ ...gas, [key]: e.target.value })} />
                </div>
              ))}
            </div>
            {danger.length > 0 && (
              <div role="alert" style={{ marginTop: '0.75rem', padding: '0.85rem 1rem', border: '2px solid var(--color-ruby)', borderRadius: 'var(--radius-md)', color: 'var(--color-err-text)', fontWeight: 600 }}>
                <AlertTriangle size={18} style={{ verticalAlign: 'middle' }} /> Gaz hors limites : {danger.join(' ; ')}.
                <br />N'entrez pas dans la zone. La déclaration partira en « zone non sûre ».
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="hse-reentry" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><Clock size={14} /> Période de ré-entrée (minutes)</label>
            <input id="hse-reentry" type="number" min="0" name="reentry_minutes" className="form-input" placeholder="Ex : 30" required />
          </div>

          <label className="form-checkbox-label"><input type="checkbox" name="face_safe" className="form-checkbox" required={!danger.length} /> Front sécurisé (purgé de tout bloc instable)</label>
          <label className="form-checkbox-label"><input type="checkbox" name="ventilation_ok" className="form-checkbox" required={!danger.length} /> Ventilation primaire et secondaire actives</label>
          <label className="form-checkbox-label"><input type="checkbox" className="form-checkbox" required={!danger.length} /> Niveaux de gaz vérifiés (CO, NO2) dans les normes</label>
          <label className="form-checkbox-label"><input type="checkbox" name="water_sprayed" className="form-checkbox" required={!danger.length} /> Arrosage effectué (abattage des poussières)</label>
          <label className="form-checkbox-label"><input type="checkbox" name="supports_ok" className="form-checkbox" /> Soutènement vérifié</label>

          <div className="form-group">
            <label className="form-label" htmlFor="hse-notes">Remarques</label>
            <textarea id="hse-notes" name="notes" className="form-textarea" rows={2} />
          </div>

          <button type="submit" disabled={busy} style={{
            width: '100%', padding: '1rem', marginTop: '0.5rem',
            background: danger.length ? '#B91C1C' : '#047857',
            color: 'white', border: 'none', borderRadius: 'var(--radius-md)',
            fontWeight: 700, fontSize: '1rem', cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1,
            display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem',
          }}>
            {danger.length ? <AlertTriangle size={20} /> : <CheckCircle size={20} />}
            {busy ? 'Envoi…' : danger.length ? 'Signaler la zone NON sûre' : 'Certifier la zone sécurisée'}
          </button>
        </form>
      </div>

      <div style={{ marginTop: '2rem' }}>
        <h4 style={{ color: 'var(--color-stone)', marginBottom: '1rem', fontSize: '0.9rem' }}>Mes dernières déclarations</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {history.length === 0 ? (
            <p style={{ color: 'var(--color-stone)', fontSize: '0.85rem' }}>Aucune déclaration envoyée pour le moment.</p>
          ) : history.map((d) => {
            const st = STATUS[d.status] || STATUS.pending;
            return (
              <div key={d._id || d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', background: 'rgba(17,18,20,0.03)', padding: '1rem', borderRadius: 'var(--radius-md)', borderLeft: `3px solid ${st.color}` }}>
                <div>
                  <strong style={{ color: 'var(--color-white)', display: 'block' }}>{d.peg_id}</strong>
                  <span className={`mt-pill ${st.pill}`}>{st.label}</span>
                </div>
                <span style={{ color: 'var(--color-chalk)', fontSize: '0.8rem' }}>{d.date}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
