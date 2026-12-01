import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { createWorker } from 'tesseract.js';
import spanish from '@tesseract.js-data/spa';

const DEFAULT_PORT = 8124;
const MAX_BYTES = 8 * 1024 * 1024;

export function resolveOcrEngine({
  env = process.env,
  exists = existsSync,
  rapidPython = fileURLToPath(new URL('../../tmp/rapidocr-venv/Scripts/python.exe', import.meta.url)),
  paddlePython = fileURLToPath(new URL('../../tmp/paddle-venv/Scripts/python.exe', import.meta.url)),
} = {}) {
  const explicit = env.DENTALTRACK_OCR_ENGINE?.trim().toLowerCase();
  const customPython = env.DENTALTRACK_OCR_PYTHON?.trim();

  if (explicit === 'rapidocr') {
    return { engine: 'rapidocr', label: 'rapidocr-onnx', python: customPython || 'python3' };
  }
  if (explicit === 'paddle') {
    return { engine: 'paddle', label: 'paddleocr-v5-latin', python: customPython || paddlePython };
  }
  if (explicit === 'tesseract') {
    return { engine: 'tesseract', label: 'tesseract-spa', python: null };
  }
  if (customPython && exists(customPython)) {
    return { engine: 'rapidocr', label: 'rapidocr-onnx', python: customPython };
  }
  if (exists(rapidPython)) {
    return { engine: 'rapidocr', label: 'rapidocr-onnx', python: rapidPython };
  }
  if (exists(paddlePython)) {
    return { engine: 'paddle', label: 'paddleocr-v5-latin', python: paddlePython };
  }
  return { engine: 'tesseract', label: 'tesseract-spa', python: null };
}

function runPythonRunner(python, scriptName, bytes) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(python, [fileURLToPath(new URL(`./${scriptName}`, import.meta.url))], {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });
    const chunks = [];
    let size = 0;
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('OCR timeout'));
    }, 90_000);
    child.on('error', reject);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        child.kill();
        reject(new Error('OCR output exceeds limit'));
      } else {
        chunks.push(chunk);
      }
    });
    child.stdin.on('error', () => {});
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) return reject(new Error('OCR process failed'));
      try {
        resolvePromise(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid OCR response'));
      }
    });
    child.stdin.end(bytes);
  });
}

async function recognizeWithTesseract(bytes) {
  let worker;
  let timer;
  try {
    worker = await createWorker(spanish.code, 1, {
      langPath: spanish.langPath,
      gzip: spanish.gzip,
      cacheMethod: 'none',
      errorHandler: () => {},
    });
    const result = await Promise.race([
      worker.recognize(bytes),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('OCR timeout')), 30_000);
      }),
    ]);
    return { text: result.data.text.trim(), lines: [], engine: 'tesseract-spa' };
  } finally {
    clearTimeout(timer);
    await worker?.terminate();
  }
}

export function createOcrHandler({
  port = DEFAULT_PORT,
  engineInfo = resolveOcrEngine(),
  recognize = null,
} = {}) {
  let busy = false;
  const runRecognize =
    recognize ??
    (async (bytes) => {
      if (engineInfo.engine === 'rapidocr') {
        try {
          return await runPythonRunner(engineInfo.python, 'rapidocr_runner.py', bytes);
        } catch {
          return recognizeWithTesseract(bytes);
        }
      }
      if (engineInfo.engine === 'paddle') {
        return runPythonRunner(engineInfo.python, 'paddle_runner.py', bytes);
      }
      return recognizeWithTesseract(bytes);
    });

  return async (request, response) => {
    const { origin, host } = request.headers;
    const send = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(body));
    };

    const allowedHost =
      !host ||
      host === `127.0.0.1:${port}` ||
      host === `localhost:${port}` ||
      host === `ocr:${port}` ||
      /^127\.0\.0\.1:\d+$/.test(host) ||
      /^localhost:\d+$/.test(host);

    if (!allowedHost || (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))) {
      return send(403, { error: 'Origen no permitido.' });
    }
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }
    if (request.url === '/health' && request.method === 'GET') {
      return send(200, { engine: engineInfo.label, fallback: 'tesseract-spa' });
    }
    if (request.url !== '/recognize') return send(404, { error: 'Ruta no encontrada.' });
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return response.end();
    }
    if (request.method !== 'POST') return send(405, { error: 'Usa POST.' });
    if (busy) return send(503, { error: 'Ya hay una lectura en curso.' });
    if (!['image/png', 'image/jpeg'].includes(request.headers['content-type'])) {
      return send(415, { error: 'Elige una imagen JPG o PNG.' });
    }
    const length = Number(request.headers['content-length']);
    if (!Number.isInteger(length) || length < 1 || length > MAX_BYTES) {
      return send(413, { error: 'La imagen debe ocupar como máximo 8 MB.' });
    }

    busy = true;
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      const isPng =
        bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const isJpeg = bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      if (!isPng && !isJpeg) return send(415, { error: 'El archivo no es una imagen JPG o PNG válida.' });

      return send(200, await runRecognize(bytes));
    } catch {
      if (!response.destroyed) {
        send(422, { error: 'No se pudo leer la imagen. Prueba con una foto más nítida.' });
      }
    } finally {
      busy = false;
    }
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.DENTALTRACK_OCR_PORT || DEFAULT_PORT);
  const host = process.env.DENTALTRACK_OCR_HOST || '127.0.0.1';
  const engineInfo = resolveOcrEngine();
  const server = createServer({ requestTimeout: 95_000 }, createOcrHandler({ port, engineInfo }));
  server.listen(port, host, () =>
    console.log(`OCR local: http://${host}:${port} · motor: ${engineInfo.label} (respaldo: tesseract-spa)`),
  );
}
