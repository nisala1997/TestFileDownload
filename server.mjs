import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import site from './dist/server/index.js';

const port = Number(process.env.PORT || 3000);
const lan = process.argv.includes('--lan');
createServer(async (incoming, outgoing) => {
  try {
    const request = new Request(new URL(incoming.url, 'http://localhost'), {
      method: incoming.method,
      headers: incoming.headers,
    });
    const response = await site.fetch(request);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
    else outgoing.end();
  } catch (error) {
    if (outgoing.destroyed) return;
    if (outgoing.headersSent) outgoing.destroy(error);
    else outgoing.writeHead(500).end('Unable to serve this request');
  }
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`On this computer: http://127.0.0.1:${port}`);
  if (lan) {
    const addresses = Object.values(networkInterfaces()).flat();
    for (const address of addresses) {
      if (address.family === 'IPv4' && !address.internal) {
        console.log(`On your local network: http://${address.address}:${port}`);
      }
    }
  }
});
