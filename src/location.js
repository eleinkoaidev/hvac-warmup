// Asks the phone where it is. The answer stays on the phone.
export function whereAmI() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This phone cannot share its location.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude, accuracyFeet: coords.accuracy * 3.28084 }),
      (error) => reject(new Error(error.code === 1
        ? 'Location is turned off for this app. Allow it in the phone or browser settings.'
        : 'The phone could not find its location. Try again outside or near a window.')),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}

// True only if permission was already given, so opening the app never triggers a question.
export async function alreadyAllowed() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
}
