module.exports = url => {
  const id = url.searchParams.get('v');
  const watch = /^\/(?:watch\/?|video\.php)$/.test(url.pathname) && /^\d+$/.test(id);
  const short = url.hostname.endsWith('fb.watch') && /^\/[\w-]+\/?$/.test(url.pathname);
  if (!watch && !short && !/^\/(?:reel|share\/[rv]|(?:[\w.-]+\/)?videos|groups\/[\w.-]+\/posts)\/[\w.-]+\/?$/.test(url.pathname)) return null;
  return url.origin + url.pathname + (watch ? '?v=' + id : '');
};
