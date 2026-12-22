const MAX_URL_LENGTH = 2048;

// Só aceita http/https: impede links "javascript:..." e afins.
export function parseHttpUrl(value) {
  try {
    const url = new URL(value);
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
    return isHttp && url.href.length <= MAX_URL_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}
