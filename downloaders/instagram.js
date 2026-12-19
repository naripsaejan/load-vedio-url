module.exports = url => {
  const post = url.pathname.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)\/?$/);
  if (!post) return null;
  return 'https://www.instagram.com/' + (post[1] === 'reels' ? 'reel' : post[1]) + '/' + post[2] + '/';
};
