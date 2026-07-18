import type { VercelRequest, VercelResponse } from '@vercel/node';
import chromium from '@sparticuz/chromium';
import puppeteer, { Browser } from 'puppeteer-core';

const RENDERER_VERSION = 'puppeteer-sparticuz-v3';

// Reuse browser across warm invocations
let browserPromise: Promise<Browser> | null = null;

async function getBrowser(): Promise<Browser> {
  if (browserPromise) {
    const existing = await browserPromise;
    if (existing.connected) return existing;
  }
  browserPromise = (async () => {
    const executablePath = await chromium.executablePath();
    console.log('[pdf] chromium executablePath:', executablePath);
    return puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath,
      headless: chromium.headless,
    });
  })();
  return browserPromise;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      service: 'Avalia FIT PDF Service',
      renderer: RENDERER_VERSION,
      engine: 'puppeteer-core + @sparticuz/chromium',
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', renderer: RENDERER_VERSION });
  }

  const secret = process.env.PDF_SERVICE_SECRET;
  if (!secret) {
    return res.status(500).json({ error: 'PDF_SERVICE_SECRET not configured' });
  }
  const auth = req.headers.authorization ?? '';
  if (auth !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const url: string | undefined = body?.url;
  if (!url || !/^https?:\/\//i.test(url)) {
    return res.status(400).json({ error: 'Invalid or missing url' });
  }

  let page: Awaited<ReturnType<Browser['newPage']>> | null = null;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    await page.setViewport({ width: 1240, height: 1754, deviceScaleFactor: 2 });

    await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });

    // Wait for the report DOM (#print-root) — the React app renders it after
    // fetching the shared assessment.
    await page.waitForSelector('#print-root .pr-page', { timeout: 30000 });

    // Ensure fonts + images fully ready (report renders /aluno/:token)
    await page.evaluate(async () => {
      // @ts-ignore
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const imgs = Array.from(document.images);
      await Promise.all(
        imgs.map((img) =>
          img.complete && img.naturalWidth > 0
            ? Promise.resolve()
            : new Promise<void>((r) => {
                img.addEventListener('load', () => r(), { once: true });
                img.addEventListener('error', () => r(), { once: true });
              }),
        ),
      );
      // extra frame for layout to settle
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
    });

    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(Buffer.from(pdf));
  } catch (err: any) {
    console.error('PDF generation failed:', err);
    return res.status(500).json({
      error: 'PDF generation failed',
      renderer: RENDERER_VERSION,
      details: String(err?.message ?? err),
    });
  } finally {
    if (page) await page.close().catch(() => undefined);
  }
}