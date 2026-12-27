import { useRef, useState } from 'react';
import { Camera, Download, Printer, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { groundSupportAPI } from '../../api';
import { isoDay } from '../../utils/field';
import { isOfflineQueued, offlineQueuedText } from '../../utils/offlineFeedback';

const measurements = [
  ['rmr', 'RMR'], ['q', 'Q-System'], ['rqd', 'RQD (%)'], ['gsi', 'GSI'],
  ['cohesion', 'Cohésion (MPa)'], ['friction', 'Angle de frottement (°)'],
];
const supportFields = [
  ['support_type', 'Type de soutènement'], ['quantity', 'Quantité installée', 'number'],
  ['shotcrete_m3', 'Béton projeté (m³)', 'number'], ['concrete_m3', 'Béton (m³)', 'number'],
  ['bolt_length_m', 'Longueur des boulons (m)', 'number'], ['spacing', 'Espacement (m)'],
];
const states = { good: 'Bon état', to_monitor: 'À surveiller', damaged: 'Endommagé' };

async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = Math.round(0.299 * pixels.data[i] + 0.587 * pixels.data[i + 1] + 0.114 * pixels.data[i + 2]);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray;
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function GeologistGeotech() {
  const formRef = useRef(null);
  const filesRef = useRef(null);
  const cameraRef = useRef(null);
  const { toast } = useToast();
  const [form, setForm] = useState(() => ({
    peg_id: '', date_installed: isoDay(), state: '', notes: '',
  }));
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [savedForm, setSavedForm] = useState(null); // relevé déjà envoyé, tant qu'il n'est pas modifié
  const [showReport, setShowReport] = useState(false);
  const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));
  const measurementRows = measurements.filter(([key]) => form[key] !== undefined && form[key] !== '')
    .map(([key, label]) => [label, form[key]]);
  const supportRows = supportFields.filter(([key]) => form[key]?.trim())
    .map(([key, label]) => [label, form[key].trim()]);
  const details = [
    ...measurementRows,
    ...supportRows.filter(([label]) => label === 'Longueur des boulons (m)' || label === 'Espacement (m)'),
  ];
  const rows = [
    ['PEG', form.peg_id.trim()], ['Date', form.date_installed], ['État', states[form.state]],
    ...measurementRows, ...supportRows, ['Observations', form.notes.trim() || 'Non renseigné'],
  ];
  const valid = Boolean(form.peg_id.trim() && form.support_type?.trim() && form.state && form.quantity);
  const ready = () => valid && formRef.current.reportValidity();

  async function submit(event) {
    event.preventDefault();
    if (!ready() || busy) return;
    setBusy(true);
    try {
      const res = await groundSupportAPI.create({
        peg_id: form.peg_id.trim(), date_installed: form.date_installed,
        support_type: form.support_type.trim(), state: form.state, quantity: Number(form.quantity),
        shotcrete_m3: form.shotcrete_m3 ? Number(form.shotcrete_m3) : null,
        concrete_m3: form.concrete_m3 ? Number(form.concrete_m3) : null,
        notes: [...details.map(([label, value]) => label + ' : ' + value), form.notes.trim()].filter(Boolean).join('\n'),
      });
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else toast('Relevé enregistré.', 'success');
      setSavedForm(form);
    } catch (err) {
      toast(err?.response?.data?.detail || 'Impossible d’enregistrer le relevé.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!ready() || busy) return;
    setBusy(true);
    try {
      const { generateReport } = await import('../../utils/reportPdf');
      await generateReport({
        title: 'Fiche de suivi géotechnique', fileName: 'fiche-geotechnique.pdf',
        sections: [{ title: 'Relevé saisi', blocks: [
          { type: 'table', head: ['Champ', 'Valeur'], widths: [1, 2], rows },
          ...photos.map((photo) => ({ type: 'photo', data: photo })),
        ] }],
      });
    } catch {
      toast('Impossible de générer le PDF.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function addPhotos(event) {
    const input = event.currentTarget;
    const selected = Array.from(input.files).filter((file) => file.type.startsWith('image/')).slice(0, 3 - photos.length);
    input.value = '';
    try {
      const images = await Promise.all(selected.map(readPhoto));
      setPhotos((previous) => [...previous, ...images].slice(0, 3));
    } catch {
      toast('Impossible de lire une photo.', 'error');
    }
  }

  return (
    <section className="mt-card">
      <h1>Suivi géotechnique</h1>
      <form ref={formRef} className="mt-form field-report-form" onSubmit={submit}>
        <div className="field-report-grid">
          <label>PEG<input required value={form.peg_id} onChange={(e) => update('peg_id', e.target.value)} /></label>
          <label>Date du relevé<input type="date" required value={form.date_installed} onChange={(e) => update('date_installed', e.target.value)} /></label>
          <label>État du soutènement<select required value={form.state} onChange={(e) => update('state', e.target.value)}>
            <option value="">Choisir un état</option>
            {Object.entries(states).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        <h2>Mesures relevées</h2>
        <div className="field-report-grid">
          {measurements.map(([key, label]) => (
            <label key={key}>{label}<input type="number" min="0" step="any" value={form[key] ?? ''}
              onChange={(event) => update(key, event.target.value)} /></label>
          ))}
        </div>
        <h2>Soutènement installé</h2>
        <div className="field-report-grid">
          {supportFields.map(([key, label, type = 'text']) => (
            <label key={key}>{label}<input type={type} min={type === 'number' ? 0 : undefined}
              step={type === 'number' ? 'any' : undefined} required={['support_type', 'quantity'].includes(key)}
              value={form[key] ?? ''} onChange={(event) => update(key, event.target.value)} /></label>
          ))}
        </div>
        <label>Observations<textarea rows={3} value={form.notes} onChange={(event) => update('notes', event.target.value)} /></label>
        <div className="field-report-actions">
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={addPhotos} hidden />
          <input ref={filesRef} type="file" accept="image/*" multiple onChange={addPhotos} hidden />
          <button type="button" className="btn btn-secondary" disabled={photos.length >= 3}
            onClick={() => cameraRef.current.click()}><Camera size={16} /> Photo</button>
          <button type="button" className="btn btn-secondary" disabled={photos.length >= 3}
            onClick={() => filesRef.current.click()}>Galerie</button>
        </div>
        {photos.length > 0 && <p>Les photos sont jointes au PDF et à l’impression.</p>}
        <div className="field-report-actions">
          {photos.map((photo, index) => (
            <button type="button" className="btn btn-secondary" key={index}
              onClick={() => setPhotos((previous) => previous.filter((_, position) => position !== index))}>
              <X size={15} /> Retirer la photo {index + 1}
            </button>
          ))}
        </div>
        <div className="field-report-actions">
          <button type="button" className="btn btn-secondary" disabled={!valid || busy}
            onClick={() => { if (ready()) setShowReport(true); }}>Aperçu imprimable</button>
          <button type="button" className="btn btn-secondary" disabled={!valid || busy} onClick={download}><Download size={16} /> Télécharger le PDF</button>
          <button type="submit" className="btn btn-primary" disabled={!valid || busy || savedForm === form}>{savedForm === form ? 'Enregistré ✓' : 'Enregistrer'}</button>
        </div>
      </form>
      {showReport && (
        <div className="modal-overlay report-print-overlay">
          <section className="modal print-modal" role="dialog" aria-modal="true" aria-labelledby="geotech-paper-title">
            <article className="modal-body print-body report-paper">
              <h2 id="geotech-paper-title">Fiche de suivi géotechnique</h2>
              <dl className="report-paper-fields">
                {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
              {photos.map((photo, index) => <img className="field-report-photo" key={index} src={photo} alt={'Photo ' + (index + 1)} />)}
            </article>
            <div className="modal-footer no-print field-report-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setShowReport(false)}>Fermer</button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={16} /> Imprimer</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
