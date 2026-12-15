/* Firebase Cloud Messaging Background Service Worker */
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');

// Replace with your Firebase Web Config before deploying
firebase.initializeApp({
  apiKey: 'AIzaSyBZO6PhsUGT6_79dX0ymCZeZwdnh3m0gzU',
  authDomain: 'pbsc-ds-ai-event-hub.firebaseapp.com',
  projectId: 'pbsc-ds-ai-event-hub',
  messagingSenderId: '67875138723',
  appId: '1:67875138723:web:2bf692cd0e5cf5e1c52316',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'Event Schedule Update';
  const options = {
    body: payload.notification?.body || 'Check your event dashboard for live details.',
    tag: payload.data?.eventId || 'event-update',
  };
  self.registration.showNotification(title, options);
});
