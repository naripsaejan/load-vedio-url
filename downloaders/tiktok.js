module.exports = url => {
  if (/^(vm|vt)\./.test(url.hostname)) {
    return /^\/[\w-]+\/?$/.test(url.pathname) ? url.origin + url.pathname : null;
  }
  if (!/^\/(?:@[\w.-]+\/video\/\d+|t\/[\w-]+|v\/\d+\.html)\/?$/.test(url.pathname)) return null;
  return 'https://www.tiktok.com' + url.pathname;
};
