import { useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Cloud, Leaf, Monitor, Moon, Sun } from 'lucide-react';
import { getThemeMode, setThemeMode, subscribeThemeMode } from '../utils/theme';
import './ThemeSwitcher.css';

const icons = { light: Sun, dark: Moon, system: Monitor, 'light-blue': Cloud, 'green-beige': Leaf };

export default function ThemeSwitcher() {
  const { t } = useTranslation();
  const mode = useSyncExternalStore(subscribeThemeMode, getThemeMode);
  const group = useId();

  return (
    <fieldset className="theme-picker">
      <legend>{t('theme.label')}</legend>
      <div className="theme-picker__choices">
        {Object.entries(icons).map(([value, Icon]) => (
          <label key={value} className="theme-picker__choice">
            <input type="radio" name={group} value={value} checked={mode === value}
              onChange={() => setThemeMode(value)} />
            <span className="theme-picker__option">
              <Icon size={17} aria-hidden="true" />
              {t(`theme.${value}`)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
