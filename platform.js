const platforms = {
  facebook: { name: 'Facebook', domain: /^(?:(?:www|m|web|mbasic)\.)?(?:facebook\.com|fb\.com|fb\.watch)$/ },
  instagram: { name: 'Instagram', domain: /^(?:(?:www|m)\.)?(?:instagram\.com|instagr\.am)$/ },
  youtube: { name: 'YouTube Shorts', domain: /^(?:(?:www|m)\.)?youtube\.com$/ },
  tiktok: { name: 'TikTok', domain: /^(?:(?:www|m|vm|vt)\.)?tiktok\.com$/ }
};

function platform(url) {
  return Object.keys(platforms).find(key => platforms[key].domain.test(url.hostname));
}

if (typeof module !== 'undefined') module.exports = platform;
