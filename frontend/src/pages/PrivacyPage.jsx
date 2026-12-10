import { Link } from 'react-router-dom';

// Page publique (sans connexion) : son adresse est declaree dans App Store Connect.
// Toute evolution des donnees collectees doit etre reportee ici.
const CONTACT = 'minetrack.dc@gmail.com';
const UPDATED = '10 décembre 2026';

const S = {
  page: { maxWidth: '46rem', margin: '0 auto', padding: '2rem 1.25rem 4rem', lineHeight: 1.6, color: 'var(--color-white, #1f2937)' },
  h1: { fontSize: '1.6rem', margin: '0 0 0.25rem' },
  h2: { fontSize: '1.1rem', margin: '1.75rem 0 0.5rem' },
  muted: { color: 'var(--color-stone, #6b7280)', fontSize: '0.85rem' },
};

export default function PrivacyPage() {
  return (
    <main style={S.page}>
      <p><Link to="/login">← MineTrack</Link></p>
      <h1 style={S.h1}>Politique de confidentialité</h1>
      <p style={S.muted}>Dernière mise à jour : {UPDATED}</p>

      <p>
        MineTrack est une application de suivi des opérations minières destinée au personnel des sites
        (mineurs, géologues, superviseurs, logistique, support et encadrement). Cette page explique quelles
        données l'application traite, pourquoi, et comment supprimer votre compte.
      </p>

      <h2 style={S.h2}>Données collectées</h2>
      <ul>
        <li><strong>Compte :</strong> nom, adresse e-mail, rôle, mot de passe (stocké uniquement sous forme chiffrée) et photo de profil facultative.</li>
        <li><strong>Connexion avec Apple ou Google :</strong> l'identifiant de compte fourni par Apple, ou l'adresse e-mail vérifiée par Google. Aucun mot de passe Apple ou Google n'est reçu.</li>
        <li><strong>Saisies de terrain :</strong> rapports de poste, production, forage, sécurité (HSE), pannes, incidents, stocks, relevés géologiques, photos et coordonnées des points de mesure que vous enregistrez.</li>
        <li><strong>Notifications :</strong> le jeton de notification de votre iPhone, si vous les activez.</li>
        <li><strong>Mode hors ligne :</strong> les saisies faites sans réseau restent sur votre appareil jusqu'à leur envoi.</li>
      </ul>
      <p>MineTrack ne collecte pas votre position en continu, ne contient pas de publicité et ne vend aucune donnée.</p>

      <h2 style={S.h2}>Utilisation</h2>
      <p>
        Ces données servent uniquement à faire fonctionner l'application : vous identifier, enregistrer et
        partager les saisies avec l'encadrement de votre site, produire les rapports et envoyer les notifications.
      </p>

      <h2 style={S.h2}>Prestataires</h2>
      <ul>
        <li><strong>Vercel</strong> : hébergement de l'application et du serveur.</li>
        <li><strong>Supabase</strong> : base de données.</li>
        <li><strong>Apple</strong> : connexion avec Apple et notifications.</li>
        <li><strong>Google</strong> : connexion avec Google.</li>
        <li><strong>Assistant MineTrack</strong> : les questions que vous lui posez sont transmises à un modèle d'IA via la passerelle IA de Vercel pour produire la réponse.</li>
      </ul>

      <h2 style={S.h2}>Conservation et suppression du compte</h2>
      <p>
        Vous pouvez supprimer votre compte à tout moment depuis l'application : menu, puis
        « Supprimer mon compte ». La suppression efface immédiatement votre compte, votre photo de profil,
        vos liaisons Apple et Google, vos appareils de notification et les saisies hors ligne en attente sur
        l'appareil. Les rapports de terrain déjà transmis font partie des registres d'exploitation du site :
        ils sont conservés par l'exploitation avec le nom ou l'adresse e-mail de leur auteur tels qu'ils ont
        été enregistrés. Pour en demander l'anonymisation, écrivez à l'adresse ci-dessous.
      </p>

      <h2 style={S.h2}>Sécurité</h2>
      <p>
        Les échanges sont chiffrés (HTTPS). La session est conservée dans un cookie sécurisé, inaccessible
        aux scripts de la page.
      </p>

      <h2 style={S.h2}>Contact</h2>
      <p>
        Pour toute question ou demande sur vos données : <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <hr style={{ margin: '2.5rem 0 1.5rem', border: 0, borderTop: '1px solid rgba(127,127,127,0.3)' }} />

      <h1 style={{ ...S.h1, fontSize: '1.3rem' }} lang="en">Privacy policy (English summary)</h1>
      <div lang="en">
        <p>
          MineTrack is a mining-operations app for site staff. It processes your account details (name, email,
          role, hashed password, optional profile photo), the Apple account identifier or Google-verified email
          if you sign in with them, the field records you enter (reports, photos, measurement-point coordinates),
          and your iPhone notification token if you enable notifications. Data is used only to run the app.
          There is no advertising, no continuous location tracking and no sale of data. Service providers:
          Vercel (hosting, AI gateway for the assistant), Supabase (database), Apple and Google (sign-in,
          notifications).
        </p>
        <p>
          You can delete your account at any time in the app (menu, then “Delete my account”). This immediately
          erases your account, profile photo, Apple and Google links, notification devices and pending offline
          entries on the device. Field reports already submitted remain in the site's operating records with the
          author's name or email as recorded; to request anonymisation, contact us. Contact: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>
      </div>
    </main>
  );
}
