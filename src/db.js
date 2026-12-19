// Storage on this phone only (IndexedDB). "units" are saved records, "queue" is photos waiting for a signal.
const finished = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('hvac-guide', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('units', { keyPath: 'id' });
      request.result.createObjectStore('queue', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function store(name, mode, work) {
  const transaction = (await open()).transaction(name, mode);
  const done = new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
  const [result] = await Promise.all([finished(work(transaction.objectStore(name))), done]);
  return result;
}

export const getAll = (name) => store(name, 'readonly', (s) => s.getAll());
export const getOne = (name, id) => store(name, 'readonly', (s) => s.get(id));
export const put = (name, item) => store(name, 'readwrite', (s) => s.put(item));
export const remove = (name, id) => store(name, 'readwrite', (s) => s.delete(id));
