import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import { Plus, Trash2, RefreshCw, Search, X } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { isOfflineQueued, offlineQueuedText } from '../utils/offlineFeedback';

// Les listes de l'API exposent l'identifiant sous « _id » (row_to_dict côté serveur).
const itemId = (item) => item._id ?? item.id;

/**
 * Generic module page for listing, creating, and deleting records.
 *
 * Props:
 *  - title: string
 *  - description: string
 *  - icon: ReactNode
 *  - api: { list, create, delete }
 *  - columns: [{ key, label, render? }]
 *  - formFields: [{ key, label, type, required, options?, placeholder? }]
 *  - defaultForm: object
 *  - accentColor?: string
 */
export default function ModulePage({
  title,
  description,
  icon,
  api,
  columns,
  formFields,
  defaultForm,
  accentColor = 'var(--color-ore)',
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const { toast } = useToast();
  const { t } = useTranslation();

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await api.list();
      // API paginée par curseur: { items, next_cursor }. Garde compat si array brut.
      setItems(Array.isArray(res.data) ? res.data : res.data.items);
    } catch {
      toast(t('module.load_error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  // Premier chargement : `loading` vaut deja true, l'etat n'est pose
  // qu'a la reponse (regle react-hooks/set-state-in-effect).
  useEffect(() => {
    let alive = true;
    api.list()
      .then((res) => { if (alive) setItems(Array.isArray(res.data) ? res.data : res.data.items); })
      .catch(() => { if (alive) toast(t('module.load_error'), 'error'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const body = { ...form };
    formFields.filter((field) => field.type === 'number').forEach(({ key }) => {
      // Champ vide = non renseigné (et non pas zéro).
      body[key] = body[key] === '' || body[key] == null ? undefined : Number(body[key]);
    });
    try {
      const res = await api.create(body);
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else { toast(t('module.created'), 'success'); fetchItems(); }
      setShowModal(false);
      setForm(defaultForm);
    } catch (err) {
      const detail = err.response?.data?.detail;
      const message = !err.isAxiosError ? err.message : detail;
      toast(typeof message === 'string' && message ? message : t('module.create_error'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('module.confirm_delete'))) return;
    try {
      const res = await api.delete(id);
      if (isOfflineQueued(res)) toast(offlineQueuedText(), 'info');
      else toast(t('module.deleted'), 'success');
      setItems((prev) => prev.filter((i) => itemId(i) !== id));
    } catch {
      toast(t('module.delete_error'), 'error');
    }
  };

  const filtered = items.filter((item) => {
    if (!search) return true;
    return JSON.stringify(item).toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div>
      {/* Page header */}
      <div className="page-header">
        <div className="page-header-left">
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ color: accentColor }}>{icon}</span>
            {title}
          </h1>
          <p>{description}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={fetchItems}>
            <RefreshCw size={15} /> {t('module.refresh')}
          </button>
          <button className="btn btn-soft-orange" onClick={() => { setForm(defaultForm); setShowModal(true); }}>
            <Plus size={15} /> {t('module.add')}
          </button>
        </div>
      </div>

      {/* Search */}
      <div style={{ marginBottom: '1rem', position: 'relative', maxWidth: '360px' }}>
        <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-stone)' }} />
        <input
          className="form-input"
          style={{ paddingLeft: '2.25rem' }}
          placeholder={t('module.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button
            className="btn btn-ghost btn-icon btn-sm"
            style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', padding: '0.2rem' }}
            aria-label={t('module.clear_search')}
            onClick={() => setSearch('')}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Table */}
      <div className="card">
        <div className="table-wrapper">
          {loading ? (
            <div className="loading-container">
              <div className="loading-spinner"></div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📂</div>
              <h3>{t('module.empty')}</h3>
              <p>{t('module.first')}</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th key={col.key}>{col.label}</th>
                  ))}
                  <th>{t('module.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={itemId(item)}>
                    {columns.map((col) => (
                      <td key={col.key}>
                        {col.render ? col.render(item[col.key], item) : (item[col.key] ?? '—')}
                      </td>
                    ))}
                    <td>
                      <button
                        className="btn btn-danger btn-sm btn-icon"
                        onClick={() => handleDelete(itemId(item))}
                        title={t('module.delete')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!loading && filtered.length > 0 && (
          <div style={{ padding: '0.6rem 1rem', borderTop: '1px solid var(--color-rock-3)', fontSize: '0.75rem', color: 'var(--color-stone)' }}>
            {t('module.count', { count: filtered.length })}
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <div className="modal-header">
              <h3>{t('module.new')}</h3>
              <button className="btn btn-ghost btn-icon btn-sm" aria-label={t('module.cancel')} onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {formFields.map((field) => (
                    <div key={field.key} className="form-group">
                      <label className="form-label">
                        {field.label} {field.required && <span style={{ color: 'var(--color-ruby)' }}>*</span>}
                      </label>
                      {field.type === 'select' ? (
                        <select
                          className="form-select"
                          value={form[field.key] ?? ''}
                          onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                          required={field.required}
                        >
                          <option value="">{t('module.select')}</option>
                          {field.options?.map((opt) => (
                            <option key={opt.value ?? opt} value={opt.value ?? opt}>
                              {opt.label ?? opt}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          className="form-textarea"
                          placeholder={field.placeholder}
                          value={form[field.key] ?? ''}
                          onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                          required={field.required}
                        />
                      ) : (
                        <input
                          type={field.type || 'text'}
                          className="form-input"
                          placeholder={field.placeholder}
                          value={form[field.key] ?? ''}
                          onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                          required={field.required}
                          min={field.min}
                          max={field.max}
                          step={field.step}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  {t('module.cancel')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? <><div className="loading-spinner" style={{ width: 16, height: 16, borderWidth: 2 }}></div> {t('module.saving')}</> : t('module.create')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
