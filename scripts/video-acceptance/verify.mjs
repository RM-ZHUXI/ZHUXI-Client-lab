import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { connect, delay, until } from '../mqtt-acceptance/cdp.mjs';
import { sender } from './sender.mjs';

const output = process.argv[2];
assert(output && /^D:[\\/]/i.test(output));
const log = (kind,data) => { const row={time:Date.now(),kind,data}; fs.appendFileSync(path.join(output,'events.jsonl'),JSON.stringify(row)+'\n'); console.log(JSON.stringify(row)); };
let c, source;
try {
  c=await connect();
  c.on('Runtime.exceptionThrown',p=>log('exception',p));
  c.on('Runtime.consoleAPICalled',p=>fs.appendFileSync(path.join(output,'console.jsonl'),JSON.stringify(p)+'\n'));
  const original='<script type="module" src="/src/main.ts"></script>';
  const replacement=`<script type="module">
import {DEFAULT_MQTT_CONFIG,DEFAULT_UDP_CONFIG} from '/src/components/Dashboard/constants.ts';
DEFAULT_MQTT_CONFIG.brokerUrl='mqtt://127.0.0.1:1884'; DEFAULT_MQTT_CONFIG.port=1884;
DEFAULT_UDP_CONFIG.host='127.0.0.1'; DEFAULT_UDP_CONFIG.sourceHost='127.0.0.1';
await import('/src/api-shim.ts');
const mqttConnect=window.api.mqtt.connect;
window.api.mqtt.connect=config=>{if(!/^mqtt:\\/\\/127\\.0\\.0\\.1:/.test(config.brokerUrl))throw Error('Acceptance blocked nonloopback MQTT');return mqttConnect(config)};
const udpStart=window.api.udpStream.start;
window.api.udpStream.start=config=>{if(config.host!=='127.0.0.1'||config.sourceHost!=='127.0.0.1')throw Error('Acceptance blocked nonloopback UDP');return udpStart(config)};
await import('/src/main.ts');</script>`;
  let bootstrapError;
  c.on('Fetch.requestPaused',p=>void(async()=>{
    const html=await(await fetch('http://127.0.0.1:1420/')).text(); assert(html.includes(original));
    await c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'}],body:Buffer.from(html.replace(original,replacement)).toString('base64')});
  })().catch(e=>bootstrapError=e));
  await c.send('Fetch.enable',{patterns:[{urlPattern:'http://localhost:1420/',resourceType:'Document',requestStage:'Request'}]});
  await c.send('Page.navigate',{url:'http://localhost:1420/'});
  await until(async()=>{if(bootstrapError)throw bootstrapError;return c.eval('Boolean(document.querySelector(".udp-mjpeg-stream"))')},30000);
  await c.eval(`window.__videoTestDashboard=document.querySelector('.udp-mjpeg-stream').__vueParentComponent.setupState`);
  log('setup',await c.eval('({keys:Object.keys(window.__videoTestDashboard),state:document.querySelector("#app").__vue_app__.config.globalProperties.$pinia.state.value.dashboard})'));
  const status=()=>c.eval('window.api.udpStream.getStatus()');
  log('before-start',await status());
  await c.eval(`window.__videoTestDashboard.ipAddress='127.0.0.1'`);
  await delay(200);
  await c.eval('window.__videoTestDashboard.connect()');
  await until(async()=>(await status()).running);
  log('started',await status());
  source=await sender(path.join(output,'source.h265'));
  const snap=async name=>{
    const display=await c.eval(`(()=>{const i=document.querySelector('.udp-mjpeg-stream'),r=i.getBoundingClientRect();const v={src:i.src,width:i.naturalWidth,height:i.naturalHeight,visible:getComputedStyle(i).display!=='none',rect:{x:r.x,y:r.y,width:r.width,height:r.height}};if(i.naturalWidth){const canvas=document.createElement('canvas');canvas.width=i.naturalWidth;canvas.height=i.naturalHeight;canvas.getContext('2d').drawImage(i,0,0);v.png=canvas.toDataURL('image/png').split(',')[1]}return v})()`);
    if(display.png){const bytes=Buffer.from(display.png,'base64');display.hash=createHash('sha256').update(bytes).digest('hex');if(name)fs.writeFileSync(path.join(output,name+'.png'),bytes);delete display.png;}
    const row={status:await status(),sent:{...source.counters},display};log(name??'sample',row);return row;
  };
  const play=async(seconds)=>{const started=Date.now();let next=started, sample=started+1000;while(Date.now()-started<seconds*1000){await source.frame();next+=50;await delay(Math.max(0,next-Date.now()));if(Date.now()>=sample){await snap();sample=Date.now()+4700;}}};
  await play(8);
  const first=await snap('first-frame');
  fs.writeFileSync(path.join(output,'dashboard-first.png'),Buffer.from((await c.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  assert(first.display.width===640 && first.display.visible,'No displayed 640px video');
  await play(180);
  await snap('continuous-end');
  await delay(2000);const settled=await snap('interruption-settled');await delay(8000);const stopped=await snap('interruption-stopped');
  assert(stopped.status.running,'Receiver stopped/crashed during source interruption');
  log('interruption-characterization',{sameImage:settled.display.hash===stopped.display.hash,sameFrames:settled.status.stats.receivedFrames===stopped.status.stats.receivedFrames});
  source.restart();await play(7);const recovered=await snap('recovered');assert(recovered.status.stats.receivedFrames>stopped.status.stats.receivedFrames);
  await source.invalid();await delay(500);await snap('invalid-udp');source.restart();await play(6);await snap('after-invalid');
  await c.eval('window.__videoTestDashboard.stopUdpStream()');await until(async()=>!(await status()).running);log('explicit-stop',await status());
  await c.eval('window.__videoTestDashboard.connect()');await until(async()=>(await status()).running);source.restart();await play(5);await snap('explicit-restart');
  // Existing source selector event handler; no camera device is opened.
  await c.eval('window.__videoTestDashboard.isSettingsVisible=true');await delay(500);
  log('source-switch',await c.eval(`(()=>{const s=document.querySelector('.video-source-manager').__vueParentComponent.setupState;s.handleSourceTypeChange('file');return {source:window.__videoTestDashboard.videoSource}})()`));
  await delay(1500);log('after-source-switch',await status());
  await c.eval('window.__videoTestDashboard.stopUdpStream()');
  log('completed',{result:'runtime observations complete'});
} catch(error) {log('failure',{message:error.stack});process.exitCode=1;}
finally {source?.close();if(c){try{await c.eval('window.api.udpStream.stop()')}catch{}c.close();}}
