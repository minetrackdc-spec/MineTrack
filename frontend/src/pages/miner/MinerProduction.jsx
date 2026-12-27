import { productionAPI } from '../../api';
import { useMinerSubmission } from './useMinerSubmission';
import { Truck, Save } from 'lucide-react';

export default function MinerProduction() {
  const { busy, submit } = useMinerSubmission();
  
  const handleSubmit = (event) => submit(event, (fields, date) => productionAPI.create({
    peg_id: fields.get('peg_id').trim(), equipment_id: fields.get('equipment_id').trim(),
    material_type: fields.get('material_type'), shift: fields.get('shift'), date,
    tonnage: Number(fields.get('tonnage')), volume_m3: Number(fields.get('volume_m3')),
  }), "Voyage de production enregistré.");

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <div style={{ padding: '0.5rem', background: 'rgba(238, 155, 95, 0.1)', borderRadius: 'var(--radius-md)', color: 'var(--color-ore)' }}>
          <Truck size={24} />
        </div>
        <h3 style={{ margin: 0, color: 'var(--color-white)', fontWeight: 700 }}>Saisie Production</h3>
      </div>

      <div style={{ background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
        <form onSubmit={handleSubmit}>
          
          <div className="form-group">
            <label className="form-label">Engin / Camion (Numéro ID)</label>
            <input type="text" className="form-input" name="equipment_id" placeholder="Ex: DT-405" required />
          </div>
          
          <div className="form-group">
            <label className="form-label">Tonnage estimé (t)</label>
            <input name="tonnage" type="number" step="any" min="0.01" className="form-input" placeholder="0.0" required />
          </div>
          
          <div className="form-group">
            <label className="form-label">Type de matériau transporté</label>
            <select name="material_type" className="form-select" required>
              <option value="minerai">Minerai Haute Teneur</option>
              <option value="minerai_bas">Minerai Basse Teneur</option>
              <option value="stérile">Stérile (Waste)</option>
              <option value="remblai">Remblai</option>
            </select>
          </div>
          
          <label className="form-group"><span className="form-label">ID PEG</span><input name="peg_id" className="form-input" required /></label>
          <label className="form-group"><span className="form-label">Volume (m³)</span><input name="volume_m3" type="number" step="any" min="0.01" className="form-input" required /></label>
          <label className="form-group"><span className="form-label">Poste</span><select name="shift" className="form-select"><option value="day">Jour</option><option value="night">Nuit</option></select></label>
          <button type="submit" disabled={busy} style={{
            width: '100%', padding: '1rem', marginTop: '1rem', 
            background: 'linear-gradient(135deg, var(--color-ore), var(--color-ore-dark))', 
            color: 'white', border: 'none', borderRadius: 'var(--radius-md)', 
            fontWeight: 700, fontSize: '1rem', cursor: 'pointer',
            display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem',
            boxShadow: '0 4px 12px rgba(238, 155, 95, 0.3)', transition: 'all 0.2s ease'
          }}>
            <Save size={20} />
            {busy ? 'Envoi…' : "Enregistrer le Voyage"}
          </button>
        </form>
      </div>

    </div>
  );
}
