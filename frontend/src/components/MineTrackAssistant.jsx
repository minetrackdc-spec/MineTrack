import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ClipboardList, MapPin, MessageCircle, Send, X } from 'lucide-react';
import './MineTrackAssistant.css';

export default function MineTrackAssistant({ role }) {
  const dialog = useRef(null);
  const thread = useRef(null);
  const sequence = useRef(0);
  const [message, setMessage] = useState('');
  const [exchanges, setExchanges] = useState([]);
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

  useEffect(() => {
    if (open && thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [exchanges, open]);

  async function send(text, action) {
    const question = text.trim();
    if (busy || !question) return;
    setBusy(true);
    const id = ++sequence.current;
    setExchanges((previous) => [...previous.slice(-11), { id, question, reply: null }]);
    const finish = (reply) => setExchanges((previous) => [...previous.slice(0, -1), { id, question, reply }]);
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
      finish(typeof reply === 'string' ? reply : 'La demande a échoué.');
      if (response.ok && !action) setMessage('');
    } catch {
      finish('Impossible de recevoir une réponse. Réessaie dans un instant.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="mt-dock__item mt-assistant-launch" type="button" aria-label="Assistant IA"
        title="Assistant IA" aria-haspopup="dialog" onClick={() => {
        dialog.current.showModal();
        setOpen(true);
      }}>
        <MessageCircle size={23} strokeWidth={1.8} aria-hidden="true" />
        <span>Assistant IA</span>
      </button>
      <dialog ref={dialog} className="mt-assistant" aria-labelledby="mt-assistant-title" onClose={() => setOpen(false)}>
        <header className="mt-assistant-header">
          <div className="mt-assistant-title">
            <img src="/logo-mark.png" width="36" height="36" alt="" />
            <h2 id="mt-assistant-title">Assistant MineTrack</h2>
          </div>
          <button className="mt-assistant-close" type="button" aria-label="Fermer l’assistant" onClick={() => dialog.current.close()}>
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="mt-assistant-thread" ref={thread} role="log" aria-label="Conversation MineTrack">
          {exchanges.length === 0 && <p className="mt-assistant-intro">Comment puis-je t’aider ?</p>}
          {exchanges.map(({ id, question, reply }) => (
            <div className="mt-assistant-exchange" key={id}>
              <p className="mt-assistant-question"><span className="mt-assistant-sr">Toi : </span>{question}</p>
              <p className="mt-assistant-reply"><span className="mt-assistant-sr">Assistant : </span>{reply ?? 'Un instant…'}</p>
            </div>
          ))}
        </div>
        <footer className="mt-assistant-compose">
          <div className="mt-assistant-shortcuts" aria-label="Raccourcis">
            <button type="button" disabled={busy} onClick={() => send('Combien de PEG sont enregistrés ?', 'count_pegs')}>
              <MapPin size={15} aria-hidden="true" /> Compter les PEG <ArrowRight size={13} aria-hidden="true" />
            </button>
            {['admin', 'supervisor'].includes(role) && (
              <button type="button" disabled={busy} onClick={() => send('Combien de comptes sont en attente ?', 'count_pending_users')}>
                <ClipboardList size={15} aria-hidden="true" /> Demandes en attente <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>
          <form onSubmit={(event) => { event.preventDefault(); void send(message); }}>
            <label className="mt-assistant-sr" htmlFor="mt-assistant-message">Ta demande</label>
            <textarea id="mt-assistant-message" rows={2} maxLength={1500} value={message} readOnly={busy}
              aria-describedby="mt-assistant-data" placeholder="Écris ta demande…"
              onChange={(event) => setMessage(event.target.value)} />
            <button type="submit" aria-label="Envoyer" disabled={busy || !message.trim()}>
              <Send size={19} aria-hidden="true" />
            </button>
          </form>
          <small id="mt-assistant-data">Les messages libres sont traités par un service IA. N’y saisis pas de données sensibles.</small>
        </footer>
      </dialog>
    </>
  );
}
