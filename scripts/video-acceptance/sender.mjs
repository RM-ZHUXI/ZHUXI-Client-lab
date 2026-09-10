import fs from 'node:fs';
import dgram from 'node:dgram';
import assert from 'node:assert/strict';

// Annex B H.265 with AUD at every access-unit boundary, generated with repeat headers.
export function sourceFrames(file) {
  const data = fs.readFileSync(file);
  const starts = [];
  for (let i = 0; i < data.length - 5; i++) {
    let n = 0;
    if (data[i] === 0 && data[i+1] === 0 && data[i+2] === 1) n = 3;
    else if (data[i] === 0 && data[i+1] === 0 && data[i+2] === 0 && data[i+3] === 1) n = 4;
    if (n) { if (((data[i+n] >> 1) & 63) === 35) starts.push(i); i += n - 1; }
  }
  assert(starts.length === 200 && starts[0] === 0, 'Expected independently validated 200-AU source');
  return starts.map((p,i) => data.subarray(p, starts[i+1] ?? data.length));
}

export async function sender(file) {
  const frames = sourceFrames(file);
  const socket = dgram.createSocket('udp4');
  await new Promise(resolve => socket.bind(0, '127.0.0.1', resolve));
  const counters = { packets: 0, bytes: 0, frames: 0, fragmentedFrames: 0, invalidPackets: 0 };
  let seq = 0;
  const send = async packet => {
    await new Promise((resolve,reject) => socket.send(packet,3334,'127.0.0.1',e=>e?reject(e):resolve()));
    counters.packets++; counters.bytes += packet.length;
  };
  return {
    counters,
    async frame() {
      const frame = frames[seq % frames.length];
      for(let offset=0,index=0;offset<frame.length;offset+=1200,index++) {
        const payload=frame.subarray(offset,offset+1200), packet=Buffer.alloc(8+payload.length);
        packet.writeUInt16BE(seq & 65535,0); packet.writeUInt16BE(index,2); packet.writeUInt32BE(frame.length,4); payload.copy(packet,8);
        await send(packet);
      }
      seq++; counters.frames++; if(frame.length>1200)counters.fragmentedFrames++;
    },
    restart() { seq = Math.ceil(seq / 200) * 200; },
    async invalid() {
      await send(Buffer.from([1,2,3]));
      await send(Buffer.alloc(8));
      const incomplete=Buffer.alloc(12); incomplete.writeUInt16BE(65000,0); incomplete.writeUInt32BE(100,4); await send(incomplete);
      counters.invalidPackets+=3;
    },
    close() { socket.close(); }
  };
}
