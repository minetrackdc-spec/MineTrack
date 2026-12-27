import { miniReportsAPI } from '../../api';
import { useMinerSubmission } from './useMinerSubmission';
import { FileText, Send } from 'lucide-react';

export default function MinerReport() {
  const { busy, submit, user } = useMinerSubmission();
  
  const handleSubmit = (event) => submit(event, (fields, date) => miniReportsAPI.create({
    peg_id: fields.get('peg_id').trim(), shift: fields.get('shift'), date,
    safety_summary: fields.get('safety_summary').trim(),
    production_summary: fields.get('production_summary').trim(),
    issues_encountered: fields.get('issues_encountered').trim(), submitted_by: user?.email,
  }), "Rapport de fin de poste enregistré.");

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <div style={{ padding: '0.5rem', background: 'rgba(245, 158, 11, 0.1)', borderRadius: 'var(--radius-md)', color: 'var(--color-gold)' }}>
          <FileText size={24} />
        </div>
        <h3 style={{ margin: 0, color: 'var(--color-white)', fontWeight: 700 }}>Rapport de Fin de Poste</h3>
      </div>

      <div style={{ background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
        <form onSubmit={handleSubmit}>
          
          <div className="form-group">
            <label className="form-label">Résumé Sécurité</label>
            <textarea className="form-textarea" name="safety_summary" placeholder="RAS, aucun incident majeur..." required></textarea>
          </div>
          
          <div className="form-group">
            <label className="form-label">Résumé Production</label>
            <textarea className="form-textarea" name="production_summary" placeholder="Objectifs atteints ? Quantité estimée..." required></textarea>
          </div>
          
          <div className="form-group">
            <label className="form-label">Problèmes rencontrés (Optionnel)</label>
            <textarea className="form-textarea" name="issues_encountered" placeholder="Retards, pannes mineures, conditions du terrain..."></textarea>
          </div>
          
          <label className="form-group"><span className="form-label">ID PEG</span><input name="peg_id" className="form-input" required /></label>
          <label className="form-group"><span className="form-label">Poste</span><select name="shift" className="form-select"><option value="Jour">Jour</option><option value="Nuit">Nuit</option></select></label>
          <button type="submit" disabled={busy} style={{
            width: '100%', padding: '1rem', marginTop: '1rem', 
            background: 'linear-gradient(135deg, var(--color-rock-3), var(--color-rock-4))', 
            color: 'var(--color-white)', border: '1px solid var(--color-stone)', borderRadius: 'var(--radius-md)', 
            fontWeight: 600, fontSize: '1rem', cursor: 'pointer',
            display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem',
            transition: 'all 0.2s ease'
          }} onMouseOver={(e) => { e.currentTarget.style.borderColor = 'var(--color-gold)'; e.currentTarget.style.color = 'var(--color-gold)'; }} onMouseOut={(e) => { e.currentTarget.style.borderColor = 'var(--color-stone)'; e.currentTarget.style.color = 'var(--color-white)'; }}>
            <Send size={18} />
            {busy ? 'Envoi…' : "Soumettre le Rapport"}
          </button>
        </form>
      </div>
    </div>
  );
}
