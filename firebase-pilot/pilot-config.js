// Public Firebase web configuration only. Leave null in the admin repository.
// Populate only in the separately deployed Firebase Hosting project.
// Never put service-account keys, customer IDs, or FCM registration tokens here.
globalThis.VE_FCM_PILOT = null;
globalThis.vePilotConfig = function(origin, raw = globalThis.VE_FCM_PILOT) {
  if (!raw || typeof raw !== 'object' || !raw.firebase || typeof raw.firebase !== 'object') return null;
  const f = raw.firebase;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(f.projectId || '')) return null;
  // Intentionally allow only this isolated project's canonical Firebase Hosting origin.
  if (origin !== 'https://' + f.projectId + '.web.app') return null;
  if (!/^AIza[A-Za-z0-9_-]{30,50}$/.test(f.apiKey || '') ||
      !/^\d{5,20}$/.test(f.messagingSenderId || '') ||
      !new RegExp('^1:' + f.messagingSenderId + ':web:[a-f0-9]{10,64}$').test(f.appId || '') ||
      !/^[A-Za-z0-9_-]{87}$/.test(raw.vapidKey || '')) return null;
  return {firebase: {apiKey:f.apiKey, projectId:f.projectId, messagingSenderId:f.messagingSenderId, appId:f.appId}, vapidKey:raw.vapidKey};
};
