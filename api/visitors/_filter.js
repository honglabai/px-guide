const ALLOWED_HOSTS = new Set([
  'pxguide.honglabai.com',
  'www.pxguide.honglabai.com'
]);

const BOT_UA_PATTERN = new RegExp(
  [
    '(?:^|[^a-z])(?:bot|crawler|spider|scraper)(?:[^a-z]|$)',
    'googlebot',
    'googleother',
    'google-inspectiontool',
    'adsbot-google',
    'mediapartners-google',
    'storebot-google',
    'apis-google',
    'duplexweb-google',
    'feedfetcher-google',
    'bingbot',
    'bingpreview',
    'msnbot',
    'adidxbot',
    'yeti\\/',
    'naverbot',
    'daumoa',
    'daum\\/',
    'kakaotalk-scrap',
    'yandex',
    'baiduspider',
    'duckduckbot',
    'slurp',
    'applebot',
    'petalbot',
    'sogou',
    'exabot',
    'ia_archiver',
    'seznambot',
    'qwantify',
    'gptbot',
    'oai-searchbot',
    'chatgpt-user',
    'claudebot',
    'claude-web',
    'anthropic-ai',
    'perplexitybot',
    'ccbot',
    'bytespider',
    'amazonbot',
    'meta-externalagent',
    'meta-externalfetcher',
    'facebookexternalhit',
    'facebot',
    'ahrefsbot',
    'semrushbot',
    'mj12bot',
    'dotbot',
    'blexbot',
    'screaming frog',
    'siteauditbot',
    'dataforseobot',
    'twitterbot',
    'linkedinbot',
    'slackbot',
    'discordbot',
    'telegrambot',
    '^whatsapp\\/',
    'pinterestbot',
    'embedly',
    'quora link preview',
    'vkshare',
    'w3c_validator',
    'headlesschrome',
    'chrome-lighthouse',
    'lighthouse',
    'pagespeed',
    'ptst\\/',
    'gtmetrix',
    'pingdom',
    'uptimerobot',
    'statuscake',
    'datadog',
    'newrelic',
    'site24x7',
    'betterstack',
    'check_http',
    'playwright',
    'puppeteer',
    'selenium',
    'webdriver',
    'phantomjs',
    'slimerjs',
    'htmlunit',
    'cypress',
    'curl\\/',
    'wget\\/',
    'python-requests',
    'python-urllib',
    'httpx',
    'aiohttp',
    'axios\\/',
    'node-fetch',
    'undici',
    'go-http-client',
    'scrapy',
    'apache-httpclient',
    '^okhttp\\/',
    '^java\\/',
    'libwww-perl',
    'postmanruntime',
    'insomnia'
  ].join('|'),
  'i'
);

export function getRequestHost(headers = {}) {
  const raw = headers['x-forwarded-host'] || headers.host || '';
  const first = Array.isArray(raw) ? raw[0] : String(raw).split(',')[0];
  return String(first || '').trim().toLowerCase().replace(/:\d+$/, '');
}

export function isAllowedHost(headers = {}) {
  return ALLOWED_HOSTS.has(getRequestHost(headers));
}

export function isBotUserAgent(userAgent = '') {
  const ua = Array.isArray(userAgent) ? userAgent[0] : String(userAgent || '');
  const trimmed = ua.trim();
  if (!trimmed) return true;
  return BOT_UA_PATTERN.test(trimmed);
}

export function isPrefetchOrCrossSite(headers = {}) {
  const purpose = String(headers['sec-purpose'] || headers.purpose || '');
  if (/\b(?:prefetch|preview)\b/i.test(purpose)) return true;

  const fetchSite = String(headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (fetchSite === 'cross-site') return true;

  return false;
}

export function shouldCountVisit(req) {
  const headers = req?.headers || {};
  if (!isAllowedHost(headers)) return false;
  if (isPrefetchOrCrossSite(headers)) return false;
  if (isBotUserAgent(headers['user-agent'])) return false;
  return true;
}
