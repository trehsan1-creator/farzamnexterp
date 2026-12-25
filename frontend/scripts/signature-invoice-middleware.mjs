import http from 'node:http'
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../..')
const RENDERER_PATH = path.join(REPO_ROOT, 'print/farzam_signature_invoice/renderer.py')
const BRAND_DIR = path.join(REPO_ROOT, 'frontend/public/brand')

const FRAPPE_ORIGIN = 'http://127.0.0.1:8080'
const FRAPPE_SITE = 'farzam.localhost'
const DOCKER_BACKEND = 'farzam-local-backend-1'

const SAFE_NAME_RE = /^[A-Za-z0-9._\-\u0600-\u06FF ]{1,140}$/
const ALLOWED_OPTIONS = ['serials', 'unit', 'payment', 'words', 'remarks', 'settlement', 'signatures', 'terms']

let cachedAssets = null

function loadBrandAssetsOnce() {
  if (cachedAssets) return cachedAssets
  const readB64 = (relPath) => {
    const full = path.join(BRAND_DIR, relPath)
    return existsSync(full) ? readFileSync(full).toString('base64') : ''
  }
  cachedAssets = {
    font_regular: readB64('fonts/Peyda-Regular.woff2'),
    font_medium: readB64('fonts/Peyda-Medium.woff2'),
    font_semibold: readB64('fonts/Peyda-SemiBold.woff2'),
    font_bold: readB64('fonts/Peyda-Bold.woff2'),
    font_extrabold: readB64('fonts/Peyda-ExtraBold.woff2'),
    lockup_dark: readB64('logo/lockup-dark.svg'),
    wedge_orange: readB64('elements/brand-wedge-orange.svg')
  }
  return cachedAssets
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

function frappeRequest(reqPath, { method = 'GET', cookie = '', body = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, FRAPPE_ORIGIN)
    const headers = {
      'X-Frappe-Site-Name': FRAPPE_SITE,
      Accept: 'application/json'
    }
    if (cookie) headers.Cookie = cookie
    let payload = null
    if (body !== null) {
      payload = JSON.stringify(body)
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = Buffer.byteLength(payload)
    }
    const req = http.request(url, { method, headers, timeout: 15000 }, (resp) => {
      const chunks = []
      resp.on('data', (c) => chunks.push(c))
      resp.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf-8')
        let parsed = null
        try { parsed = JSON.parse(raw) } catch { parsed = null }
        resolve({ status: resp.statusCode || 500, data: parsed, raw })
      })
    })
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(new Error('Frappe request timeout')) })
    if (payload !== null) req.write(payload)
    req.end()
  })
}

async function fetchOptional(reqPath, cookie) {
  try {
    const resp = await frappeRequest(reqPath, { cookie })
    if (resp.status >= 200 && resp.status < 300) return resp.data?.data ?? null
    return null
  } catch {
    return null
  }
}

async function fetchListOptional(doctype, params, cookie) {
  try {
    const qs = new URLSearchParams(params).toString()
    const resp = await frappeRequest(`/api/resource/${encodeURIComponent(doctype)}?${qs}`, { cookie })
    if (resp.status >= 200 && resp.status < 300) return resp.data?.data ?? []
    return []
  } catch {
    return []
  }
}

function runProcess(cmd, args, stdinBuffer, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] })
    const out = []
    const err = []
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('Process timeout'))
    }, timeoutMs)
    child.stdout.on('data', (c) => out.push(c))
    child.stderr.on('data', (c) => err.push(c))
    child.on('error', (e) => { clearTimeout(timer); reject(e) })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(Buffer.concat(err).toString('utf-8').slice(0, 400) || `Exit code ${code}`))
      } else {
        resolve(Buffer.concat(out))
      }
    })
    if (stdinBuffer) child.stdin.write(stdinBuffer)
    child.stdin.end()
  })
}

const WEASYPRINT_STDIN_SCRIPT = [
  'import sys, weasyprint',
  'fetcher = weasyprint.urls.URLFetcher(allowed_protocols=("data",), allow_redirects=False)',
  'html = sys.stdin.buffer.read().decode("utf-8")',
  'sys.stdout.buffer.write(weasyprint.HTML(string=html, url_fetcher=fetcher).write_pdf())'
].join('\n')

function parseOptions(searchParams) {
  const options = {}
  for (const key of ALLOWED_OPTIONS) {
    if (searchParams.has(key)) options[key] = searchParams.get(key)
  }
  return options
}

function sanitizeFilename(name) {
  const cleaned = String(name || 'invoice').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned || 'invoice'
}

export function farzamSignatureInvoicePlugin() {
  return {
    name: 'farzam-signature-invoice-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/__farzam_invoice/')) {
          return next()
        }
        if (req.method !== 'GET') {
          return sendJson(res, 405, { error: 'روش درخواست مجاز نیست.' })
        }
        try {
          const parsedUrl = new URL(req.url, 'http://127.0.0.1')
          const encodedName = parsedUrl.pathname.slice('/__farzam_invoice/'.length)
          let docName = ''
          try { docName = decodeURIComponent(encodedName).trim() } catch {
            return sendJson(res, 400, { error: 'شناسهٔ فاکتور نامعتبر است.' })
          }
          if (!docName || docName.includes('/') || docName.includes('\\') || docName.includes('..') || !SAFE_NAME_RE.test(docName)) {
            return sendJson(res, 400, { error: 'شناسهٔ فاکتور نامعتبر است.' })
          }

          const format = (parsedUrl.searchParams.get('format') || 'html').toLowerCase()
          if (format !== 'html' && format !== 'pdf') {
            return sendJson(res, 400, { error: 'قالب خروجی فقط html یا pdf است.' })
          }

          const cookie = req.headers.cookie || ''
          if (!cookie) {
            return sendJson(res, 401, { error: 'برای مشاهده یا دریافت فاکتور ابتدا وارد سیستم شوید.' })
          }

          // 1. Fetch real Sales Invoice with caller's own session cookie (enforces read permissions & sharing)
          const docResp = await frappeRequest(`/api/resource/Sales%20Invoice/${encodeURIComponent(docName)}`, { cookie })
          if (docResp.status === 401) {
            return sendJson(res, 401, { error: 'نشست شما منقضی شده است. دوباره وارد شوید.' })
          }
          if (docResp.status === 403) {
            return sendJson(res, 403, { error: 'شما مجوز مشاهدهٔ این فاکتور فروش را ندارید.' })
          }
          if (docResp.status === 404) {
            return sendJson(res, 404, { error: 'فاکتور فروش موردنظر پیدا نشد.' })
          }
          if (docResp.status < 200 || docResp.status >= 300 || !docResp.data?.data) {
            return sendJson(res, 502, { error: 'دریافت اطلاعات فاکتور از ERPNext انجام نشد.' })
          }
          const doc = docResp.data.data

          // 2. Enforce Frappe print permission explicitly with caller's session cookie (GET avoids CSRF failure)
          const permQs = new URLSearchParams({
            doctype: 'Sales Invoice',
            docname: doc.name,
            perm_type: 'print'
          }).toString()
          const permResp = await frappeRequest(`/api/method/frappe.client.has_permission?${permQs}`, {
            method: 'GET',
            cookie
          })
          const hasPrint = permResp.status >= 200 && permResp.status < 300 && permResp.data?.message?.has_permission === true
          if (!hasPrint) {
            return sendJson(res, 403, { error: 'مجوز چاپ یا صدور PDF برای این فاکتور فروش را ندارید.' })
          }

          // 3. Load optional related records with caller's own session cookie (fail-closed per record)
          const bundles = [...new Set((doc.items || []).map((i) => i.serial_and_batch_bundle).filter(Boolean))]
          const [company, companyAddr, customer, customerAddr, customerContact, bankRows, bundleEntries] = await Promise.all([
            doc.company ? fetchOptional(`/api/resource/Company/${encodeURIComponent(doc.company)}`, cookie) : Promise.resolve(null),
            doc.company_address ? fetchOptional(`/api/resource/Address/${encodeURIComponent(doc.company_address)}`, cookie) : Promise.resolve(null),
            doc.customer ? fetchOptional(`/api/resource/Customer/${encodeURIComponent(doc.customer)}`, cookie) : Promise.resolve(null),
            doc.customer_address ? fetchOptional(`/api/resource/Address/${encodeURIComponent(doc.customer_address)}`, cookie) : Promise.resolve(null),
            doc.contact_person ? fetchOptional(`/api/resource/Contact/${encodeURIComponent(doc.contact_person)}`, cookie) : Promise.resolve(null),
            doc.company
              ? fetchListOptional('Bank Account', {
                fields: JSON.stringify(['account_name', 'bank', 'bank_account_no', 'iban']),
                filters: JSON.stringify([['is_company_account', '=', 1], ['disabled', '=', 0], ['company', '=', doc.company]]),
                limit_page_length: '1'
              }, cookie)
              : Promise.resolve([]),
            bundles.length
              ? fetchListOptional('Serial and Batch Entry', {
                fields: JSON.stringify(['parent', 'serial_no', 'qty']),
                filters: JSON.stringify([['parent', 'in', bundles]]),
                limit_page_length: '5000'
              }, cookie)
              : Promise.resolve([])
          ])

          const payload = {
            doc,
            company,
            company_address: companyAddr,
            customer,
            customer_address: customerAddr,
            customer_contact: customerContact,
            bank_account: Array.isArray(bankRows) && bankRows.length ? bankRows[0] : null,
            bundle_entries: Array.isArray(bundleEntries) ? bundleEntries : [],
            options: parseOptions(parsedUrl.searchParams),
            assets: loadBrandAssetsOnce()
          }

          // 4. Render single-source-of-truth HTML via Python Jinja2 renderer (offline, autoescaped)
          const htmlBuffer = await runProcess('python', [RENDERER_PATH, 'html'], Buffer.from(JSON.stringify(payload), 'utf-8'), 20000)

          if (format === 'html') {
            res.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
              'X-Content-Type-Options': 'nosniff',
              'Cache-Control': 'no-store',
              'Content-Length': htmlBuffer.length
            })
            res.end(htmlBuffer)
            return
          }

          // 5. Render PDF from the EXACT same HTML via WeasyPrint inside the local Frappe backend container
          const pdfBuffer = await runProcess(
            'docker',
            ['exec', '-i', DOCKER_BACKEND, 'env/bin/python', '-c', WEASYPRINT_STDIN_SCRIPT],
            htmlBuffer,
            60000
          )
          const safeFile = sanitizeFilename(doc.name)
          res.writeHead(200, {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="Farzam-Invoice-${safeFile}.pdf"`,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'no-store',
            'Content-Length': pdfBuffer.length
          })
          res.end(pdfBuffer)
        } catch (error) {
          const message = error instanceof Error ? error.message : 'خطای داخلی'
          console.error('[signature-invoice]', message)
          return sendJson(res, 500, { error: 'صدور فاکتور انجام نشد. لطفاً دوباره تلاش کنید.' })
        }
      })
    }
  }
}
