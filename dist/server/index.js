const sizes = [500_000_000, ...[1, 2, 3, 5, 10, 20, 50, 100, 200].map(gb => gb * 1_000_000_000)];
const binarySizes = new Map([1, 2, 3, 5, 10, 20, 50, 100, 200].map(gib => [
  gib * 1024 ** 3,
  { label: `${gib} GiB (${(gib * 1024).toLocaleString('en-US')} MiB)`, filename: `test-${gib}GiB.bin` },
]));
const datasets = {
  'orders.csv': 'order_id,region,units,unit_price\r\n1001,West,3,12.50\r\n1002,North,1,49.00\r\n1003,South,8,5.25\r\n',
  'readings.csv': 'timestamp,sensor_id,temperature_c,humidity_pct\r\n2026-01-01T10:00:00Z,S01,24.8,61\r\n2026-01-01T10:05:00Z,S01,25.1,60\r\n2026-01-01T10:10:00Z,S01,25.0,62\r\n',
};

const encoder = new TextEncoder();
const sample = new Uint8Array(1024 ** 2);
// Use a fixed pseudorandom block so any byte offset is reproducible after a restart.
let seed = 0x6d2b79f5;
for (let i = 0; i < sample.length; i++) {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  sample[i] = seed & 255;
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;

  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return { start, end };
}
const formatBytes = bytes => `${bytes.toLocaleString('en-US')} bytes`;
const downloadLink = (size, label) => `<a href="/download/${size}" download><strong>${label}</strong><small>${formatBytes(size)}</small></a>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test File Downloads</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#10151e;color:#edf3fc;font:1rem/1.6 system-ui,sans-serif}
main{max-width:68rem;margin:auto;padding:clamp(1.25rem,5vw,4rem)}h1{font-size:clamp(2.5rem,7vw,4.75rem);line-height:1.05;letter-spacing:-.055em;margin:0 0 1rem}h2{font-size:1.3rem;margin:2.5rem 0 .75rem}
p{color:#b4c2d7;max-width:48rem;margin:0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.75rem}
a{display:flex;flex-direction:column;padding:1rem 1.15rem;border:1px solid #36465c;border-radius:.8rem;background:#192435;color:#eff5ff;text-decoration:none;min-height:5rem}
a:hover,a:focus-visible{background:#22344e;border-color:#8ee4cf}a:focus-visible{outline:2px solid #8ee4cf;outline-offset:3px}strong{font-size:1.35rem}small{color:#8ee4cf;font-size:.875rem}.note{margin-top:1rem}
#download-total{position:sticky;bottom:0;max-width:none;padding:.85rem 1.25rem max(.85rem,env(safe-area-inset-bottom));background:#192435;color:#eff5ff;border-top:1px solid #36465c;text-align:center}
#download-total:empty{display:none}
</style></head><body><main>
<h1>Test file downloads</h1><p>Download synthetic files to test transfer speeds, or grab a sample CSV to test a data import.</p>
<h2>Binary test files</h2>
<div class="grid">${sizes.map(size => {
  const label = size >= 1e9 ? `${size / 1e9} GB` : '500 MB';
  return downloadLink(size, label);
}).join('')}</div>
<p class="note">Sizes use decimal units. A 100 GB or 200 GB download uses that amount of data and disk space.</p>
<h2>Files sized in multiples of 1,024</h2>
<div class="grid">${Array.from(binarySizes, ([size, file]) => downloadLink(size, file.label)).join('')}</div>
<h2>Sample datasets</h2><div class="grid">
<a href="/datasets/orders.csv" download><strong>Orders</strong><small>${formatBytes(encoder.encode(datasets['orders.csv']).length)}</small></a>
<a href="/datasets/readings.csv" download><strong>Sensor readings</strong><small>${formatBytes(encoder.encode(datasets['readings.csv']).length)}</small></a>
</div></main><p id="download-total" role="status"></p>
<script>
  const total = document.querySelector('#download-total');
  for (const link of document.querySelectorAll('a[download]')) {
    link.addEventListener('click', () => {
      const name = link.querySelector('strong').textContent;
      const size = link.querySelector('small').textContent;
      total.textContent = name + ' download · Total size ' + size;
    });
  }
</script></body></html>`;

function attachment(request, filename, type, length, body, status = 200, extraHeaders = {}) {
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: {
      'Content-Type': type,
      'Content-Length': String(length),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, no-transform',
      ...extraHeaders,
    },
  });
}

export default {
  fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const path = new URL(request.url).pathname;
    if (path === '/') {
      return new Response(request.method === 'HEAD' ? null : html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    const filename = path.slice('/datasets/'.length);
    if (path.startsWith('/datasets/') && Object.hasOwn(datasets, filename)) {
      const csv = encoder.encode(datasets[filename]);
      return attachment(request, filename, 'text/csv; charset=utf-8', csv.length, csv);
    }

    const size = Number(/^\/download\/(\d+)$/.exec(path)?.[1]);
    const binaryFile = binarySizes.get(size);
    if (!binaryFile && !sizes.includes(size)) return new Response('File not found', { status: 404 });

    const etag = `"test-block-v1-${size}"`;
    const headers = { 'Accept-Ranges': 'bytes', ETag: etag };
    const ifRange = request.headers.get('If-Range');
    const range = request.method === 'GET' && (!ifRange || ifRange === etag)
      ? byteRange(request.headers.get('Range'), size) : null;
    if (range && (range.start >= size || range.end < range.start)) {
      return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
    }

    const { start, end } = range ?? { start: 0, end: size - 1 };
    const length = end - start + 1;
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    let position = start;
    let stream = request.method === 'HEAD' ? null : new ReadableStream({
      pull(controller) {
        const offset = position % sample.length;
        const count = Math.min(65_536, end - position + 1, sample.length - offset);
        controller.enqueue(sample.subarray(offset, offset + count));
        position += count;
        if (position > end) controller.close();
      },
    });
    if (stream && typeof FixedLengthStream !== 'undefined') {
      const { readable, writable } = new FixedLengthStream(length);
      // The response stream propagates pipe failures to the client.
      void stream.pipeTo(writable).catch(() => {});
      stream = readable;
    }
    const downloadName = binaryFile?.filename ?? `test-${size >= 1e9 ? size / 1e9 + 'GB' : '500MB'}.bin`;
    return attachment(request, downloadName, 'application/octet-stream', length, stream, range ? 206 : 200, headers);
  },
};

