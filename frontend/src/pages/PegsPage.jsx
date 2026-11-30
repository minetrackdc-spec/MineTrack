import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { MapPin } from 'lucide-react';
import ModulePage from '../components/ModulePage';
import { pegsAPI } from '../api';
import { statusBadge, STATUS_COLORS } from '../utils/badges';

const getColumns = (t) => [
  { key: 'peg_id', label: t('pegModule.id') },
  { key: 'zone', label: t('pegModule.zone') },
  {
    key: 'status',
    label: t('pegModule.status'),
    render: (v) => statusBadge(v, STATUS_COLORS, t('pegModule.' + v, { defaultValue: v || '—' })),
  },
  { key: 'date_installed', label: t('pegModule.date') },
  {
    key: 'coordinates',
    label: t('pegModule.coordinates'),
    render: (v) => Number.isFinite(v?.lat) && Number.isFinite(v?.lng)
      ? `${v.lat.toFixed(4)}, ${v.lng.toFixed(4)}` : '—',
  },
  { key: 'notes', label: t('pegModule.notes') },
];

const getFormFields = (t) => [
  { key: 'peg_id', label: t('pegModule.id'), required: true, placeholder: 'PEG-001' },
  { key: 'zone', label: t('pegModule.zone'), required: true, placeholder: t('pegModule.zone_example') },
  { key: 'latitude', label: t('pegModule.latitude'), placeholder: '-11,65' },
  { key: 'longitude', label: t('pegModule.longitude'), placeholder: '27,48' },
  {
    key: 'status', label: t('pegModule.status'), type: 'select', required: true,
    options: ['active', 'completed', 'pending'].map(value => ({ value, label: t('pegModule.' + value) }))
  },
  { key: 'date_installed', label: t('pegModule.date'), type: 'date' },
  { key: 'notes', label: t('pegModule.notes'), type: 'textarea', placeholder: t('pegModule.notes_example') },
];

const defaultForm = { peg_id: '', zone: '', status: 'active', date_installed: '', notes: '' };

const pegFormAPI = {
  ...pegsAPI,
  create({ latitude, longitude, ...form }) {
    const latText = latitude?.trim() || '';
    const lngText = longitude?.trim() || '';
    if (!latText && !lngText) return pegsAPI.create(form);
    const lat = Number(latText.replace(',', '.'));
    const lng = Number(lngText.replace(',', '.'));
    if (!latText || !lngText || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new Error(i18n.t('pegModule.invalid_coordinates'));
    }
    return pegsAPI.create({ ...form, coordinates: { lat, lng } });
  },
};

export default function PegsPage() {
  const { t } = useTranslation();
  return (
    <ModulePage
      title={t('nav.pegs')}
      description={t('pegModule.description')}
      icon={<MapPin size={22} />}
      api={pegFormAPI}
      columns={getColumns(t)}
      formFields={getFormFields(t)}
      defaultForm={defaultForm}
      accentColor="var(--color-ore)"
    />
  );
}
