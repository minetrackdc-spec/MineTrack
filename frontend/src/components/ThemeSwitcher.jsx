import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react';
import { getThemeMode, setThemeMode, subscribeThemeMode } from '../utils/theme';

const icons = { light: Sun, dark: Moon, system: Monitor };

export default function ThemeSwitcher() {
  const { t } = useTranslation();
  const mode = useSyncExternalStore(subscribeThemeMode, getThemeMode);
  const Icon = icons[mode];

  return (
    <label className="lang-bubble lang-bubble--block">
      <Icon size={17} aria-hidden="true" />
      <span>{t(`theme.${mode}`)}</span>
      <ChevronDown className="lang-bubble__chev" size={16} aria-hidden="true" />
      <select aria-label={t('theme.label')} value={mode} onChange={(event) => setThemeMode(event.target.value)}>
        {Object.keys(icons).map(value => <option value={value} key={value}>{t(`theme.${value}`)}</option>)}
      </select>
    </label>
  );
}
