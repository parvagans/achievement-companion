const prefix = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">'
  + '<filter id="gray" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/></filter>'
  + '<image href="');
const suffix = encodeURIComponent('" width="64" height="64" filter="url(#gray)"/></svg>');

/** Steam's legacy carousel and its query-based list share this exact wrapper. */
export function xeniaGrayscaleIconUrl(iconUrl: string): string {
  return prefix + encodeURIComponent(iconUrl) + suffix;
}

export function readXeniaGrayscaleIconSource(url: string): string | undefined {
  if (!url.startsWith(prefix) || !url.endsWith(suffix)) return undefined;
  try {
    return decodeURIComponent(url.slice(prefix.length, -suffix.length));
  } catch {
    return undefined;
  }
}
