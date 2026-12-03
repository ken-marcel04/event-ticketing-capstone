function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function splitSegments(pathname) {
  const normalized = normalizePath(pathname);
  if (normalized === '/') return [];
  return normalized.slice(1).split('/');
}

export function createRouter() {
  const routes = [];

  function add(method, pattern, handler) {
    routes.push({
      method: method.toUpperCase(),
      segments: splitSegments(pattern),
      handler,
    });
  }

  function match(method, pathname) {
    const upperMethod = method.toUpperCase();
    const targetSegments = splitSegments(pathname);

    for (const route of routes) {
      if (route.method !== upperMethod) continue;
      if (route.segments.length !== targetSegments.length) continue;

      const params = {};
      let matched = true;

      for (let i = 0; i < route.segments.length; i += 1) {
        const routeSeg = route.segments[i];
        const targetSeg = targetSegments[i];

        if (routeSeg.startsWith(':')) {
          params[routeSeg.slice(1)] = decodeURIComponent(targetSeg);
        } else if (routeSeg !== targetSeg) {
          matched = false;
          break;
        }
      }

      if (matched) {
        return { handler: route.handler, params };
      }
    }

    return null;
  }

  return {
    add,
    get: (pattern, handler) => add('GET', pattern, handler),
    post: (pattern, handler) => add('POST', pattern, handler),
    put: (pattern, handler) => add('PUT', pattern, handler),
    patch: (pattern, handler) => add('PATCH', pattern, handler),
    delete: (pattern, handler) => add('DELETE', pattern, handler),
    match,
  };
}