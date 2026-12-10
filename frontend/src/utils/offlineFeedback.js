import i18n from '../i18n';

// Une écriture faite sans réseau est mise en file par api.js, qui renvoie une
// réponse 202 marquée `_offline_queued`. L'écran doit alors dire « en attente »,
// pas « enregistré » : l'action ne sera réelle qu'au retour du réseau.
export const isOfflineQueued = (res) => Boolean(res?.data?._offline_queued);

export const offlineQueuedText = () => i18n.t('offline.queued');
