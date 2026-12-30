const KEY = 'movie-bingo-host-verification';
let current = null;

export function getHostCaptchaReceipt() {
  try {
    return localStorage.getItem(KEY) || current;
  } catch {
    console.warn('Saved host verification is unavailable in this browser.');
    return current;
  }
}

export function saveHostCaptchaReceipt(receipt) {
  current = receipt;
  try {
    if (receipt) localStorage.setItem(KEY, receipt);
    else localStorage.removeItem(KEY);
  } catch {
    console.warn('Host verification could not be saved for the next visit.');
  }
}
