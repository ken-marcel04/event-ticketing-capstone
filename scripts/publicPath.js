import path from 'node:path';

// Map a URL path onto a file inside root, or return null when it would escape.
export function resolvePublicPath(root, urlPath) {
  if (typeof root !== 'string' || typeof urlPath !== 'string') return null;
  let pathname = urlPath.split('?')[0].split('#')[0];
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const relativeUrl = pathname === '/' ? 'index.html' : pathname.replace(/^[/\\]+/, '');
  if (relativeUrl.split(/[/\\]/).some((part) => part === '..')) return null;
  const full = path.resolve(root, relativeUrl);
  const relative = path.relative(root, full);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return full;
}
