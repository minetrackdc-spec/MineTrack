import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import './MineTrackAssistant.css';

export default function MineTrackAssistant({ role }) {
  const dialog = useRef(null);
  const [message, setMessage] = useState('');
  const [exchange, setExchange] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = dialog.current;
    if (!open || !viewport || !panel) return;

    function fitPanel() {
      panel.style.setProperty('--assistant-viewport-top', `${viewport.offsetTop}px`);
      panel.style.setProperty('--assistant-viewport-height', `${viewport.height}px`);
    }

    fitPanel();
    viewport.addEventListener('resize', fitPanel);
    viewport.addEventListener('scroll', fitPanel);
    return () => {
      viewport.removeEventListener('resize', fitPanel);
      viewport.removeEventListener('scroll', fitPanel);
    };
  }, [open]);

  async function send(text, action) {
    const question = text.trim();
    if (busy || !question) return;
    setBusy(true);
    setExchange({ question });
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action ? { action } : { message: question }),
        signal: AbortSignal.timeout(25000),
      });
      const data = await response.json();
      const reply = response.ok ? data.reply : data.detail;
      setExchange({ question, reply: typeof reply === 'string' ? reply : 'La demande a échoué.' });
      if (response.ok && !action) setMessage('');
    } catch {
      setExchange({ question, reply: 'Impossible de recevoir une réponse. Réessaie dans un instant.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn btn-primary mt-assistant-launch" type="button" onClick={() => {
        dialog.current.showModal();
        setOpen(true);
      }}>
        <MessageCircle size={19} aria-hidden="true" /> Assistant IA
      </button>
      <dialog ref={dialog} className="mt-assistant" aria-labelledby="mt-assistant-title" onClose={() => setOpen(false)}>
        <header className="mt-assistant-header">
          <h2 id="mt-assistant-title">Assistant MineTrack</h2>
          <button className="btn btn-secondary" type="button" aria-label="Fermer l’assistant" onClick={() => dialog.current.close()}>
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="mt-assistant-body">
          <p>Pose une question sur MineTrack ou demande un brouillon de rapport de shift.</p>
          <div className="mt-assistant-shortcuts">
            <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => send('Combien de PEG sont enregistrés ?', 'count_pegs')}>
              Compter les PEG
            </button>
            {['admin', 'supervisor'].includes(role) && (
              <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => send('Combien de comptes sont en attente ?', 'count_pending_users')}>
                Demandes en attente
              </button>
            )}
          </div>
          {exchange && (
            <div className="mt-assistant-exchange" aria-live="polite">
              <p><strong>Toi</strong><br />{exchange.question}</p>
              <p><strong>Assistant</strong><br />{busy ? 'Un instant…' : exchange.reply}</p>
            </div>
          )}
          <form onSubmit={(event) => { event.preventDefault(); void send(message); }}>
            <label htmlFor="mt-assistant-message">Ta demande</label>
            <textarea className="form-input" id="mt-assistant-message" rows={3} maxLength={1500} value={message} disabled={busy}
              aria-describedby="mt-assistant-data" placeholder="Ex. Prépare un modèle de rapport de shift"
              onChange={(event) => setMessage(event.target.value)} />
            <small id="mt-assistant-data">Le texte libre est envoyé à un service IA. Évite les mots de passe et les données sensibles.</small>
            <button className="btn btn-primary" type="submit" disabled={busy || !message.trim()}>
              <Send size={16} aria-hidden="true" /> Envoyer
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
