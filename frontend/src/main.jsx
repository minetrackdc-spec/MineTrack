import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.jsx'
import { initAnalytics } from './utils/analytics'
import { initTheme } from './utils/theme'

initTheme()

// Google Analytics : ne fait rien si VITE_GA_MEASUREMENT_ID n'est pas defini.
initAnalytics()

// Mode offline réel : cache l'app shell pour un chargement sans réseau après la 1ère visite.
// L'activation d'un service worker ne doit pas interrompre un formulaire ou une navigation.
// Un chargement de page défaillant propose une actualisation explicite dans RouteContent.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      // Vérifie une éventuelle nouvelle version à chaque chargement de page.
      reg.update().catch(() => {});
    }).catch(() => {
      // Échec silencieux : l'app fonctionne quand même en ligne sans le SW.
    });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
