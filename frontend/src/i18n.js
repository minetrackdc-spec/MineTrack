import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import fr from './locales/fr/translation.json';
import en from './locales/en/translation.json';
import sw from './locales/sw/translation.json';
import ln from './locales/ln/translation.json';
import lu from './locales/lu/translation.json';
import kg from './locales/kg/translation.json';

const locales = { fr, en, sw, ln, lu, kg };

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
});

i18n.use(LanguageDetector).use(initReactI18next).init({
  resources: Object.fromEntries(Object.entries(locales).map(([code, translation]) => [code, { translation }])),
  supportedLngs: Object.keys(locales),
  fallbackLng: 'fr',
  load: 'languageOnly',
  interpolation: { escapeValue: false },
  detection: {
    order: ['localStorage', 'navigator', 'htmlTag'],
    caches: ['localStorage'],
    lookupLocalStorage: 'i18nextLng',
    convertDetectedLanguage: language => language.toLowerCase().split(/[-_]/)[0],
  },
});

export default i18n;
