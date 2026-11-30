# Vérification MineTrack

Appliquer la boucle de vérification à chaque changement, y compris les retouches visuelles, les traductions et les réglages.

1. Inventorier les pages, options, rôles et appareils concernés. Pour une vérification générale, partir de toutes les routes et de toutes les actions de l’application.
2. Tester les parcours concernés depuis leurs points d’entrée habituels. Vérifier les résultats visibles, les erreurs et, pour les opérations d’écriture, la persistance après actualisation. Utiliser des données de test isolées pour les opérations qui modifient ou suppriment des données.
3. Corriger les anomalies dans le périmètre de la demande, rejouer les parcours qui ont échoué et vérifier les régressions dans les parcours connexes. Répéter ce cycle jusqu’à réussite ou jusqu’à un blocage concret.
4. Après une publication, confirmer le commit déployé, actualiser l’application et refaire les vérifications essentielles sur l’adresse de production. Inclure un contrôle sur iPhone quand le changement concerne l’app iOS et qu’un appareil est accessible.
5. Indiquer ce qui a été testé, l’environnement utilisé et les points bloqués ou encore à vérifier. Une compilation réussie, une réponse HTTP 200 ou un aperçu responsive ne valide que le contrôle réalisé.

À chaque modification de l’application, y compris une retouche web, lancer aussi une nouvelle compilation iOS via GitHub Actions. Après publication de la version web concernée, vérifier que le build est traité par Apple et affecté au groupe TestFlight interne MineTrack. Indiquer le numéro exact du nouveau build et son statut.
