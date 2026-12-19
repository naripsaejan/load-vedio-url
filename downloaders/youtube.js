module.exports = url => {
  const short = url.pathname.match(/^\/shorts\/([\w-]{11})\/?$/);
  return short ? 'https://www.youtube.com/shorts/' + short[1] : null;
};
