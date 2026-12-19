const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { executable } = require('./tools');
const {randomUUID} = require('node:crypto');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'clip-test-'));
const samples = ['https://www.facebook.com/share/r/test/', 'https://instagram.com/reel/test/',
  'https://www.youtube.com/shorts/Abcd1234_56?si=ignored', 'https://vt.tiktok.com/test/'];
const original = cp.execFile;
const fixture = http.createServer((req, res) => {
  const file = path.join(dir, req.url === '/audio' ? 'audio.m4a' : 'video.mp4');
  res.setHeader('Content-Length', fs.statSync(file).size);
  fs.createReadStream(file).pipe(res);
});

// Substitute only the remote extractor input. Keep yt-dlp, ffmpeg and HTTP streaming real.
cp.execFile = function () {};
cp.execFile[require('node:util').promisify.custom] = (exe,args,options) => {
  args.splice(-2,2,'--load-info-json',path.join(dir,'sample.json'));
  return require('node:util').promisify(original)(exe,args,options);
};const {videoURL,handle} = require('./server');
cp.execFile = original;
const app = http.createServer((req,res) => handle(req,res).catch(e => {
  console.error(e);
  res.writeHead(500).end();
}));
function post(endpoint,url,height=0) {
  return new Promise((resolve,reject) => {
    const req = http.request({hostname:'127.0.0.1',port:app.address().port,path:endpoint,method:'POST',
      headers:{host:'127.0.0.1:3080',origin:'http://127.0.0.1:3080','content-type':'application/json'}},
    res => {
      const chunks = [];
      res.on('data',chunk => chunks.push(chunk));
      res.on('end',()=>resolve([res.statusCode,Buffer.concat(chunks)]));
    });
    req.on('error',reject);
    req.end(JSON.stringify({url,height,id:randomUUID()}));
  });
}
async function test() {
  for (const url of [...samples,'https://www.tiktok.com/@demo/video/123','https://facebook.com/watch?v=123']) assert(videoURL(url));
  for (const url of ['https://youtube.com/watch?v=123','https://www.tiktok.com/@user',
    'https://instagram.com/profile','https://facebook.com.example.org/reel/123','http://localhost/']) assert.equal(videoURL(url),null);
  await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + fixture.address().port;
  const ffmpeg = executable('ffmpeg');
  cp.execFileSync(ffmpeg,['-loglevel','error','-f','lavfi','-i','color=size=320x240:duration=1','-c:v','libx264',path.join(dir,'video.mp4')]);
  cp.execFileSync(ffmpeg,['-loglevel','error','-f','lavfi','-i','sine=duration=1','-c:a','aac',path.join(dir,'audio.m4a')]);
  fs.writeFileSync(path.join(dir,'sample.json'), JSON.stringify({
    id:'demo',title:'คลิปทดสอบ',extractor:'generic',extractor_key:'Generic',webpage_url:base,
    formats:[
      {format_id:'a',url:base+'/audio',ext:'m4a',vcodec:'none',acodec:'aac'},
      {format_id:'v',url:base+'/video',ext:'mp4',height:240,width:320,vcodec:'avc1',acodec:'none'}
    ]
  }));
  assert.equal((await post('/info','https://youtube.com/'))[0],400);
  for(const url of samples) {
    const [status,body] = await post('/info',url);
    assert.equal(status,200);
    assert.deepEqual(JSON.parse(body).heights,[240]);
    assert.equal(JSON.parse(body).title,'คลิปทดสอบ');
  }
  const [status,data] = await post('/video',samples[2],240);
  assert.equal(status,200);
  const streams = cp.execFileSync(executable('ffprobe'),['-v','error','-show_entries','stream=codec_type','-of','csv=p=0','pipe:0'],{input:data}).toString();
  assert.match(streams,/video/);
  assert.match(streams,/audio/);
  console.log('PASS - URL validation, metadata, resolution, MP4 video and audio');
}
test().finally(()=>{
  app.close();
  fixture.close();
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
});


