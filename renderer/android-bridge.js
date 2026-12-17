(() => {
  const capacitor = window.Capacitor;
  const isAndroid = capacitor?.isNativePlatform?.() && capacitor.getPlatform?.() === 'android';
  if (!isAndroid || window.studentyAPI) return;

  const browser = capacitor.registerPlugin('Browser');
  document.body.classList.add('android-app');

  const defaults = {
    notesData: {
      subjects: [
        { id: 'general', name: 'General', color: '#3b82f6' },
        { id: 'math', name: 'Mathematics', color: '#8b5cf6' },
        { id: 'science', name: 'Science', color: '#10b981' }
      ],
      notes: [{
        id: 'welcome-note',
        subjectId: 'general',
        title: 'Welcome to Studenty',
        content: 'Your notes, subjects, attached images, study cards, study websites, and student portals are saved locally on your device.',
        images: [],
        updatedAt: Date.now()
      }]
    },
    flashcardsData: {
      decks: [{
        id: 'starter-deck',
        subjectId: 'general',
        title: 'Study Tips',
        cards: [
          {
            id: 'card-1',
            front: 'What is active recall?',
            back: 'Testing yourself on material rather than passively re-reading it.',
            mastered: false
          },
          {
            id: 'card-2',
            front: 'What is spaced repetition?',
            back: 'Reviewing information at increasing intervals over time to improve long-term retention.',
            mastered: false
          }
        ]
      }]
    },
    portals: [
      { id: 'teams', name: 'Microsoft Teams', url: 'https://teams.cloud.microsoft', builtin: true, color: '#5b5fc7' },
      { id: 'classroom', name: 'Google Classroom', url: 'https://classroom.google.com', builtin: true, color: '#1e8e3e' },
      { id: 'canvas', name: 'Canvas', url: 'https://canvas.instructure.com', builtin: true, color: '#e63946' },
      { id: 'moodle', name: 'Moodle', url: 'https://moodle.org', builtin: true, color: '#f98012' }
    ],
    websites: [
      { id: 'wayground', name: 'Wayground', url: 'https://wayground.com', category: 'Practice & Quizzes', builtin: true, color: '#8b5cf6' },
      { id: 'geogebra', name: 'GeoGebra', url: 'https://www.geogebra.org/calculator', category: 'Math & Graphing', builtin: true, color: '#3b82f6' },
      { id: 'desmos', name: 'Desmos', url: 'https://www.desmos.com/calculator', category: 'Graphing Calculator', builtin: true, color: '#16a34a' },
      { id: 'khan-academy', name: 'Khan Academy', url: 'https://www.khanacademy.org', category: 'Lessons & Practice', builtin: true, color: '#0ea5e9' },
      { id: 'quizlet', name: 'Quizlet', url: 'https://quizlet.com', category: 'Flashcards & Study', builtin: true, color: '#4f46e5' },
      { id: 'wolframalpha', name: 'WolframAlpha', url: 'https://www.wolframalpha.com', category: 'Computational Solver', builtin: true, color: '#ea580c' }
    ],
    settings: {
      activePortalId: 'classroom',
      portalPanelOpen: false,
      portalPanelWidth: 520,
      theme: 'dark'
    }
  };

  let databasePromise;
  function getDatabase() {
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open('studenty-android', 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('values', { keyPath: 'key' });
          request.result.createObjectStore('images', { keyPath: 'fileName' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return databasePromise;
  }

  async function databaseRequest(storeName, mode, operation) {
    const database = await getDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function makeId() {
    return crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function dataUrlFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function saveImage(dataUrl, originalName) {
    const fileName = `${Date.now()}-${makeId()}`;
    await databaseRequest('images', 'readwrite', (store) =>
      store.put({ fileName, dataUrl })
    );
    return {
      id: makeId(),
      fileName,
      originalName,
      fileUrl: dataUrl
    };
  }

  window.studentyAPI = {
    isAndroid: true,
    loadAll: async () => {
      const values = {};
      for (const [key, fallback] of Object.entries(defaults)) {
        const stored = await databaseRequest('values', 'readonly', (store) => store.get(key));
        values[key] = stored ? stored.value : fallback;
        if (!stored) {
          await databaseRequest('values', 'readwrite', (store) => store.put({ key, value: fallback }));
        }
      }
      return {
        ...values,
        platformInfo: { platform: 'android' }
      };
    },
    saveNotes: (value) => databaseRequest('values', 'readwrite', (store) =>
      store.put({ key: 'notesData', value })
    ).then(() => true),
    saveFlashcards: (value) => databaseRequest('values', 'readwrite', (store) =>
      store.put({ key: 'flashcardsData', value })
    ).then(() => true),
    savePortals: (value) => databaseRequest('values', 'readwrite', (store) =>
      store.put({ key: 'portals', value })
    ).then(() => value),
    saveWebsites: (value) => databaseRequest('values', 'readwrite', (store) =>
      store.put({ key: 'websites', value })
    ).then(() => value),
    saveSettings: (value) => databaseRequest('values', 'readwrite', (store) =>
      store.put({ key: 'settings', value })
    ).then(() => value),
    attachImage: () => new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.addEventListener('change', async () => {
        try {
          const images = await Promise.all(Array.from(input.files || []).map(async (file) =>
            saveImage(await dataUrlFromFile(file), file.name)
          ));
          resolve(images);
        } catch (error) {
          reject(error);
        }
      }, { once: true });
      input.addEventListener('cancel', () => resolve([]), { once: true });
      input.click();
    }),
    saveClipboardImage: async ({ base64Data, ext = '.png', originalName = 'pasted-image.png' }) => {
      if (!base64Data) return null;
      const subtype = ext.replace(/^\./, '').toLowerCase();
      return saveImage(`data:image/${subtype};base64,${base64Data}`, originalName);
    },
    deleteImage: async (fileName) => {
      if (!fileName) return false;
      await databaseRequest('images', 'readwrite', (store) => store.delete(fileName));
      return true;
    },
    openExternal: (url) => {
      const safeUrl = String(url || '').trim();
      if (!/^https?:\/\//i.test(safeUrl)) return;
      return browser.open({ url: safeUrl });
    },
    windowMinimize: () => {},
    windowMaximize: () => {},
    windowClose: () => {},
    appQuit: () => {}
  };
})();
