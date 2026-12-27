import { useState } from 'react';
import { useToast } from '../../contexts/ToastContext';
import { equipmentPannesAPI } from '../../api';
import { useAuth } from '../../contexts/AuthContext';
import { Wrench, AlertCircle } from 'lucide-react';
import BreakdownPhotos from '../../components/BreakdownPhotos';
import { isoDay } from '../../utils/field';

export default function MinerEquipment() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [photos, setPhotos] = useState([]);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (processingPhotos || isSending) return;
    const form = e.currentTarget;
    const formData = new FormData(form);
    setIsSending(true);
    try {
      const { data } = await equipmentPannesAPI.create({
        equipment_id: formData.get('equipment_id'),
        issue_type: formData.get('issue_type'),
        description: formData.get('description'),
        reported_date: isoDay(),
        reported_by: user?.name || user?.email || 'Mineur',
        status: 'open',
        photos,
      });
      toast(data?._offline_queued ? 'Panne conservée sur cet appareil. Synchronisation en attente.' : 'Panne enregistrée.', data?._offline_queued ? 'info' : 'success');
      form.reset();
      setPhotos([]);
    } catch {
      toast("Erreur : la panne n'a pas pu être transmise", "error");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <div style={{ padding: '0.5rem', background: 'rgba(245, 158, 11, 0.1)', borderRadius: 'var(--radius-md)', color: 'var(--color-warning)' }}>
          <Wrench size={24} />
        </div>
        <h3 style={{ margin: 0, color: 'var(--color-white)', fontWeight: 700 }}>Signaler Panne Engin</h3>
      </div>

      <div style={{ background: 'var(--color-rock-2)', border: '1px solid var(--color-warning)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', boxShadow: 'inset 0 0 20px rgba(245, 158, 11, 0.05)' }}>
        <form onSubmit={handleSubmit}>
          
          <div className="form-group">
            <label className="form-label">ID Engin</label>
            <input type="text" name="equipment_id" className="form-input" placeholder="Ex: LHD-102" required />
          </div>
          
          <div className="form-group">
            <label className="form-label">Type de problème principal</label>
            <select className="form-select" name="issue_type" required>
              <option value="">Sélectionner une catégorie...</option>
              <option value="mecanique">Mécanique (Moteur, Transmission...)</option>
              <option value="electrique">Électrique / Électronique</option>
              <option value="hydraulique">Hydraulique (Fuite, Pression...)</option>
              <option value="pneu">Pneumatique (Crevaison)</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          
          <div className="form-group">
            <label className="form-label">Description des symptômes</label>
            <textarea className="form-textarea" name="description" rows="3" placeholder="Ex: Fuite d'huile sous le vérin de levage, perte de puissance..." required></textarea>
          </div>

          <BreakdownPhotos photos={photos} onChange={setPhotos} processing={processingPhotos}
            onProcessing={setProcessingPhotos} disabled={isSending} onError={message => toast(message, "error")} />

          <button type="submit" disabled={isSending || processingPhotos} style={{
            width: '100%', padding: '1rem', marginTop: '1rem', 
            background: 'linear-gradient(135deg, var(--color-warning), #D97706)', 
            color: 'white', border: 'none', borderRadius: 'var(--radius-md)', 
            fontWeight: 800, fontSize: '1rem', cursor: isSending ? 'wait' : 'pointer', opacity: isSending ? 0.7 : 1,
            display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem',
            boxShadow: '0 4px 12px rgba(245, 158, 11, 0.3)', transition: 'all 0.2s ease', textTransform: 'uppercase'
          }}>
            <AlertCircle size={20} />
            {isSending ? 'Envoi...' : 'Demander une Intervention'}
          </button>
        </form>
      </div>

    </div>
  );
}
