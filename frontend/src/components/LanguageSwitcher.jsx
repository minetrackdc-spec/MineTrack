import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Globe, ChevronDown } from 'lucide-react';

// Meme liste et meme ordre partout (connexion, barre laterale, menu mobile).
const LANGUAGES = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
  { code: 'sw', label: 'Kiswahili' },
  { code: 'ln', label: 'Lingala' },
  { code: 'kg', label: 'Kikongo' },
  { code: 'lu', label: 'Tshiluba' },
];

export default function LanguageSwitcher({ variant, className = '', style }) {
  const { t, i18n } = useTranslation();
  const details = useRef(null);
  const trigger = useRef(null);
  const code = (i18n.language || i18n.resolvedLanguage || 'fr').slice(0, 2);
  const current = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

  function close() {
    details.current.open = false;
    trigger.current.focus({ preventScroll: true });
  }

  return (
    <details ref={details} className={`language-picker${variant === 'block' ? ' language-picker--block' : ''} ${className}`.trim()}
      style={style} onKeyDown={event => {
        if (event.key === 'Escape' && details.current.open) {
          event.stopPropagation();
          close();
        }
      }}>
      <summary ref={trigger} className="lang-bubble" aria-label={`${t('login.choose_language')} · ${current.label}`}>
        <Globe size={17} strokeWidth={1.8} aria-hidden="true" />
        <span className="lang-bubble__label">{current.label}</span>
        <ChevronDown size={16} aria-hidden="true" className="lang-bubble__chev" />
      </summary>
      <div className="language-picker__choices">
        {LANGUAGES.map(({ code: value, label }) => (
          <button type="button" key={value} lang={value} aria-pressed={value === current.code} onClick={() => {
            i18n.changeLanguage(value);
            close();
          }}>
            {label}
            {value === current.code && <Check size={16} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </details>
  );
}
