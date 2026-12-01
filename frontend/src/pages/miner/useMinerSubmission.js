import { useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

export function useMinerSubmission() {
  const { user } = useAuth();
  const { toast } = useToast();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);

  async function submit(event, save, success, reset) {
    event.preventDefault();
    if (sending.current) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const emptyField = Array.from(form.elements).find(field => field.required && typeof field.value === 'string' && !field.value.trim());
    if (emptyField) {
      emptyField.focus();
      toast('Renseignez tous les champs obligatoires.', 'error');
      return;
    }

    sending.current = true;
    setBusy(true);
    try {
      const { data } = await save(fields, new Date().toLocaleDateString('sv-SE'));
      if (data?._offline_queued) {
        toast('Saisie conservée sur cet appareil. Synchronisation en attente.', 'info');
      } else {
        toast(success, 'success');
      }
      form.reset();
      reset?.();
    } catch {
      toast('Échec de l’enregistrement. Vos champs sont conservés.', 'error');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return { busy, submit, user };
}
