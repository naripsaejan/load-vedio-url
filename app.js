const form = document.getElementById('downloadForm');
const urlInput = document.getElementById('videoUrl');
const pasteButton = document.getElementById('pasteButton');
const status = document.getElementById('status');
const previewSection = document.getElementById('previewSection');
const videoPreview = document.getElementById('videoPreview');
const previewUrl = document.getElementById('previewUrl');
const saveLink = document.getElementById('saveLink');

if (window.lucide) {
  window.lucide.createIcons();
}

function setStatus(message, isError = true) {
  status.textContent = message;
  status.style.color = isError ? '#b33d31' : '#5f7300';
}

function getFileName(url) {
  try {
    const pathname = new URL(url).pathname;
    const name = decodeURIComponent(pathname.split('/').filter(Boolean).pop() || 'video');
    return name.includes('.') ? name : `${name}.mp4`;
  } catch {
    return 'video.mp4';
  }
}

pasteButton.addEventListener('click', async () => {
  if (!navigator.clipboard?.readText) {
    setStatus('เบราว์เซอร์นี้ไม่อนุญาตให้วางอัตโนมัติ กรุณากด Ctrl+V');
    urlInput.focus();
    return;
  }

  try {
    const text = await navigator.clipboard.readText();
    urlInput.value = text.trim();
    urlInput.dispatchEvent(new Event('input'));
  } catch {
    setStatus('ไม่สามารถอ่านคลิปบอร์ดได้ กรุณาวางลิงก์ด้วย Ctrl+V');
  }
});

const submitButton = form.querySelector('button[type=submit]');

const details = document.getElementById('details');
const quality = document.getElementById('quality');
const prepare = document.getElementById('prepare');
const progress = document.getElementById('progress');
const thumbnail = document.getElementById('thumbnail');
const clipTitle = document.getElementById('clipTitle');
let request;
let selected;
let blobUrl;

function clearPlayer() {
  videoPreview.onloadedmetadata = videoPreview.onerror = null;
  videoPreview.removeAttribute('src');
  videoPreview.load();
  previewSection.hidden = true;
  saveLink.removeAttribute('href');
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = null;
}

function resetPreview() {
  request?.abort();
  selected = null;
  clearPlayer();
  details.hidden = progress.hidden = thumbnail.hidden = true;
  thumbnail.removeAttribute('src');
  submitButton.disabled = prepare.disabled = quality.disabled = false;
  let site;
  let unsupportedYoutube = false;
  try {
    const url = new URL(urlInput.value.trim());
    site = platform(url);
    unsupportedYoutube = site === 'youtube' && !/^\/shorts\/[\w-]{11}\/?$/.test(url.pathname);
  } catch {}
  for (const badge of document.querySelectorAll('[data-site]')) {
    badge.classList.toggle('selected', !unsupportedYoutube && badge.dataset.site === site);
  }
  if (unsupportedYoutube) return setStatus('สำหรับ YouTube กรุณาใช้ลิงก์ /shorts/');
  setStatus(site ? 'ตรวจพบลิงก์ ' + platforms[site].name : '', false);
}

async function api(endpoint, payload, signal) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify(payload), signal
  });
  if (!response.ok) {
    const messages = {
      400: 'ใช้ลิงก์โพสต์วิดีโอหรือ Reels โดยตรง สำหรับ YouTube ให้ใช้ลิงก์ /shorts/',
      413: 'ไฟล์เกิน 200 MB ลองเลือกความละเอียดที่ต่ำลง',
      429: 'ระบบกำลังดึงคลิปอื่น กรุณาลองอีกครั้งในอีกสักครู่',
      503: 'ไม่พบ yt-dlp กรุณารัน npm install ในโฟลเดอร์เว็บ'
    };
    throw new Error(messages[response.status] || 'ดึงคลิปไม่ได้ โปรดตรวจสอบว่าเป็นคลิปสาธารณะที่เปิดได้โดยไม่ต้องเข้าสู่ระบบ และไฟล์ไม่เกิน 200 MB');
  }
  return response;
}

function showPlayer(source, name, label) {
  const show = () => {
    previewUrl.textContent = label;
    saveLink.href = source;
    saveLink.download = name;
    previewSection.hidden = false;
    previewSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  videoPreview.onloadedmetadata = () => {
    show();
    setStatus('วิดีโอพร้อมแล้ว กดบันทึกไฟล์เพื่อดาวน์โหลด', false);
  };
  videoPreview.onerror = () => {
    if (blobUrl) show();
    setStatus(blobUrl ? 'เล่นตัวอย่างไม่ได้ แต่ยังบันทึกไฟล์ได้' : 'เปิดวิดีโอไม่ได้ กรุณาใช้ลิงก์จากแพลตฟอร์มที่รองรับหรือไฟล์วิดีโอโดยตรง');
  };
  videoPreview.preload = 'metadata';
  videoPreview.src = source;
}

urlInput.addEventListener('input', resetPreview);
form.addEventListener('submit', async event => {
  event.preventDefault();
  resetPreview();
  let url;
  try {
    url = new URL(urlInput.value.trim());
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error();
  } catch {
    return setStatus('กรุณาใส่ลิงก์วิดีโอ http หรือ https ที่ถูกต้อง');
  }
  const site = platform(url);
  setStatus('กำลังตรวจสอบวิดีโอ…', false);
  if (!site) return showPlayer(url.href, getFileName(url.href), url.href);
  if (location.protocol === 'file:') return setStatus('กรุณารัน node server.js แล้วเปิด http://127.0.0.1:3080');
  request = new AbortController();
  const {signal} = request;
  submitButton.disabled = true;
  try {
    const response = await api('/info', {url:url.href, id:crypto.randomUUID()}, signal);
    const info = await response.json();
    if (signal.aborted) return;
    selected = {url:url.href, site};
    clipTitle.textContent = info.title;
    if (info.thumbnail) {
      thumbnail.onerror = () => { thumbnail.hidden = true; };
      thumbnail.hidden = false;
      thumbnail.src = info.thumbnail;
    }
    quality.replaceChildren(new Option('ดีที่สุดที่มี', '0'));
    for (const height of info.heights) quality.add(new Option(height + 'p', height));
    details.hidden = false;
    setStatus('เลือกความละเอียดแล้วกดดึงไฟล์ MP4', false);
    details.scrollIntoView({behavior:'smooth', block:'nearest'});
  } catch (error) {
    if (!signal.aborted) setStatus(error.message);
  } finally {
    if (!signal.aborted) submitButton.disabled = false;
  }
});

quality.addEventListener('change', () => {
  clearPlayer();
  setStatus('กดดึงไฟล์ MP4 เพื่อใช้ความละเอียดที่เลือก', false);
});

prepare.addEventListener('click', async () => {
  if (!selected) return;
  clearPlayer();
  const {signal} = request;
  const {url, site} = selected;
  const id = crypto.randomUUID();
  submitButton.disabled = prepare.disabled = quality.disabled = true;
  progress.hidden = false;
  progress.removeAttribute('value');
  setStatus('กำลังเตรียมไฟล์…', false);
  let polling = true;
  const timer = setInterval(async () => {
    try {
      const response = await fetch('/progress/' + id, {signal});
      if (!response.ok) return;
      const state = await response.json();
      if (!polling || signal.aborted) return;
      if (state.merging) {
        progress.removeAttribute('value');
        setStatus('กำลังรวมภาพและเสียง…', false);
      } else if (Number.isFinite(state.percent)) {
        progress.value = state.percent;
        setStatus('กำลังดาวน์โหลดส่วนปัจจุบัน ' + state.percent + '%', false);
      }
    } catch { /* A missed update does not affect the file transfer. */ }
  }, 600);
  try {
    const response = await api('/video', {url, id, height:Number(quality.value)}, signal);
    polling = false;
    const blob = await response.blob();
    if (signal.aborted) return;
    blobUrl = URL.createObjectURL(blob);
    showPlayer(blobUrl, site + '-' + Date.now() + '.mp4', clipTitle.textContent);
  } catch (error) {
    if (!signal.aborted) setStatus(error.message);
  } finally {
    polling = false;
    clearInterval(timer);
    if (!signal.aborted) {
      progress.hidden = true;
      submitButton.disabled = prepare.disabled = quality.disabled = false;
    }
  }
});
