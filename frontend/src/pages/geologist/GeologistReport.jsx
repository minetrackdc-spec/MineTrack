import { useRef, useState } from 'react';
import { Download, Send } from 'lucide-react';
import { miniReportsAPI } from '../../api';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { currentShift, isoDay } from '../../utils/field';
import { isOfflineQueued, offlineQueuedText } from '../../utils/offlineFeedback';

const fields = [
  { key: 'weather_conditions', label: 'Conditions météo' },
  { key: 'safety_summary', label: 'Sécurité et observations du terrain' },
  { key: 'production_summary', label: 'Activités et résultats observés', required: true },
  { key: 'issues_encountered', label: 'Problèmes rencontrés' },
];

export default function GeologistReport() {
  const formRef = useRef(null);
  const { toast } = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState(() => ({
    date: isoDay(),
    shift: currentShift() === 'day' ? 'Jour' : 'Nuit',
    peg_id: '',
    weather_conditions: '',
    safety_summary: '',
    production_summary: '',
    issues_encountered: '',
  }));
  const [busy, setBusy] = useState(false);
  const [savedForm, setSavedForm] = useState(null); // rapport déjà transmis, tant qu'il n'est pas modifié
  const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));
  const canSubmit = Boolean(form.peg_id.trim() && form.date && form.production_summary.trim());

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    try {
      const res = await miniReportsAPI.create({
        ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])),
        submitted_by: user?.email || user?.name,
      });
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else toast('Rapport transmis.', 'success');
      setSavedForm(form);
    } catch (err) {
      toast(err?.response?.data?.detail || 'Impossible de transmettre le rapport.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!formRef.current.reportValidity() || !canSubmit || busy) return;
    setBusy(true);
    try {
      const { generateReport } = await import('../../utils/reportPdf');
      await generateReport({
        title: 'Mini-rapport géologique',
        period: form.date,
        fileName: 'mini-rapport-geologique.pdf',
        preparedBy: user?.name,
        sections: [{
          title: 'Relevé du shift',
          blocks: [{
            type: 'table', head: ['Champ', 'Valeur'], widths: [1, 2],
            rows: [
              ['PEG', form.peg_id.trim()],
              ['Shift', form.shift],
              ...fields.map(({ key, label }) => [label, form[key].trim() || 'Non renseigné']),
            ],
          }],
        }],
      });
    } catch {
      toast('Impossible de générer le rapport PDF.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-card" style={{ maxWidth: '50rem', margin: '0 auto' }}>
      <h1>Mini-rapport géologique</h1>
      <form ref={formRef} className="mt-form field-report-form" onSubmit={submit}>
        <div className="field-report-grid">
          <label>PEG<input required value={form.peg_id} onChange={(event) => update('peg_id', event.target.value)} /></label>
          <label>Date<input required type="date" value={form.date} onChange={(event) => update('date', event.target.value)} /></label>
          <label>Shift<select value={form.shift} onChange={(event) => update('shift', event.target.value)}>
            <option>Jour</option><option>Nuit</option>
          </select></label>
        </div>
        {fields.map(({ key, label, required }) => (
          <label key={key}>{label}<textarea required={required} rows={3} value={form[key]}
            onChange={(event) => update(key, event.target.value)} /></label>
        ))}
        <div className="field-report-actions">
          <button type="button" className="btn btn-secondary" disabled={!canSubmit || busy} onClick={download}><Download size={16} /> Télécharger le PDF</button>
          <button type="submit" className="btn btn-primary" disabled={!canSubmit || busy || savedForm === form}><Send size={16} /> {savedForm === form ? 'Transmis ✓' : 'Transmettre au superviseur'}</button>
        </div>
      </form>
    </section>
  );
}
