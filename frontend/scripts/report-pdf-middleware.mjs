import http from 'node:http'
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../..')
const RENDERER_PATH = path.join(REPO_ROOT, 'print/farzam_report/renderer.py')
const TEMPLATE_PATH = path.join(REPO_ROOT, 'print/farzam_report/farzam_report.html')
const BRAND_DIR = path.join(REPO_ROOT, 'frontend/public/brand')

const FRAPPE_ORIGIN = 'http://127.0.0.1:8080'
const FRAPPE_SITE = 'farzam.localhost'
const DOCKER_BACKEND = 'farzam-local-backend-1'
const MAX_BODY_BYTES = 2 * 1024 * 1024

// Strict allowlist mapping report IDs to their real ERPNext permission DocType
const REPORT_ALLOWLIST = {
  'sales-register': 'Sales Invoice',
  'sales-by-customer': 'Sales Invoice',
  'sales-by-item': 'Sales Invoice',
  'gross-profit': 'Sales Invoice',
  'sales-returns': 'Sales Invoice',
  'purchase-register': 'Purchase Invoice',
  'purchase-by-supplier': 'Purchase Invoice',
  'purchase-returns': 'Purchase Invoice',
  'stock-balance': 'Bin',
  'stock-ledger': 'Stock Ledger Entry',
  'stock-ageing': 'Item',
  'serial-ledger': 'Serial No',
  'profit-loss': 'GL Entry',
  'balance-sheet': 'GL Entry',
  'trial-balance': 'GL Entry',
  'general-ledger': 'GL Entry',
  'cash-flow': 'GL Entry',
  'expense-report': 'GL Entry',
  'bank-cash-ledger': 'GL Entry',
  'payments-report': 'Payment Entry',
  'ar-summary': 'Sales Invoice',
  'ap-summary': 'Purchase Invoice',
  'payroll-cost': 'Salary Slip',
  'payroll-history': 'Salary Slip',
  'employee-advances': 'Employee Advance',
  'monthly-attendance': 'Attendance',
  'contracts-active': 'Contract',
  'contracts-expiring': 'Contract',
  'contracts-expired': 'Contract'
}

let cachedAssets = null
function loadAssets() {
  if (cachedAssets) return cachedAssets
  const b64 = rel => {
    const full = path.join(BRAND_DIR, rel)
    return existsSync(full) ? readFileSync(full).toString('base64') : ''
  }
  cachedAssets = {
    font_regular: b64('fonts/Peyda-Regular.woff2'),
    font_medium: b64('fonts/Peyda-Medium.woff2'),
    font_semibold: b64('fonts/Peyda-SemiBold.woff2'),
    font_bold: b64('fonts/Peyda-Bold.woff2'),
    lockup_dark: b64('logo/lockup-dark.svg')
  }
  return cachedAssets
}

function frappeGet(reqPath, cookie) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, FRAPPE_ORIGIN)
    const req = http.request(url, {
      method: 'GET',
      headers: {
        'X-Frappe-Site-Name': FRAPPE_SITE,
        Accept: 'application/json',
        ...(cookie ? { Cookie: cookie } : {})
      },
      timeout: 15000
    }, resp => {
      const chunks = []
      resp.on('data', c => chunks.push(c))
      resp.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf-8')
        let parsed = null
        try { parsed = JSON.parse(raw) } catch { parsed = null }
        resolve({ status: resp.statusCode || 500, data: parsed })
      })
    })
    req.on('error', reject)
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.end()
  })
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

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', chunk => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}'))
      } catch {
        reject(new Error('INVALID_JSON'))
      }
    })
    req.on('error', reject)
  })
}

function renderReportPdf(payload) {
  return new Promise((resolve, reject) => {
    const wrapper = [
      'import json, pathlib, sys, tempfile',
      'data = json.loads(sys.stdin.read())',
      'd = pathlib.Path(tempfile.mkdtemp())',
      '(d / "farzam_report.html").write_text(data["tpl"], encoding="utf-8")',
      '(d / "renderer.py").write_text(data["py"], encoding="utf-8")',
      'sys.path.insert(0, str(d))',
      'import renderer',
      'sys.stdout.buffer.write(renderer.render_pdf(data["payload"]))'
    ].join('\n')
    const proc = spawn('docker', ['exec', '-i', DOCKER_BACKEND, '/home/frappe/frappe-bench/env/bin/python', '-c', wrapper], {
      stdio: ['pipe', 'pipe', 'pipe']
    })
    const out = []
    const err = []
    proc.stdout.on('data', c => out.push(c))
    proc.stderr.on('data', c => err.push(c))
    proc.on('error', reject)
    proc.on('close', code => {
      if (code !== 0) reject(new Error(Buffer.concat(err).toString('utf-8') || `renderer exit ${code}`))
      else resolve(Buffer.concat(out))
    })
    proc.stdin.end(JSON.stringify({
      tpl: readFileSync(TEMPLATE_PATH, 'utf-8'),
      py: readFileSync(RENDERER_PATH, 'utf-8'),
      payload
    }))
  })
}

export function farzamReportPdfPlugin() {
  return {
    name: 'farzam-report-pdf-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/__farzam_report_pdf') return next()
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'روش درخواست مجاز نیست.' })

        const cookie = req.headers.cookie || ''
        try {
          const userResp = await frappeGet('/api/method/frappe.auth.get_logged_user', cookie)
          if (userResp.status !== 200 || !userResp.data?.message || userResp.data.message === 'Guest') {
            return sendJson(res, 401, { error: 'برای دریافت PDF گزارش ابتدا وارد سامانه شوید.' })
          }

          const body = await readJsonBody(req)
          const reportId = String(body.reportId || '')
          const refDoctype = REPORT_ALLOWLIST[reportId]
          if (!refDoctype) return sendJson(res, 400, { error: 'شناسه گزارش نامعتبر است.' })

          const permQs = new URLSearchParams({ doctype: refDoctype, docname: '', perm_type: 'read' })
          const permResp = await frappeGet(`/api/method/frappe.client.has_permission?${permQs}`, cookie)
          if (permResp.status !== 200 || permResp.data?.message?.has_permission !== true) {
            return sendJson(res, 403, { error: 'مجوز مشاهده یا دریافت PDF این گزارش را ندارید.' })
          }

          const payload = {
            title: String(body.title || reportId).slice(0, 120),
            description: String(body.description || '').slice(0, 240),
            from_date: body.fromDate || null,
            to_date: body.toDate || null,
            generated_date: new Date().toISOString().slice(0, 10),
            currency_unit: body.currencyUnit === 'rial' ? 'rial' : 'toman',
            columns: Array.isArray(body.columns) ? body.columns.slice(0, 20) : [],
            rows: Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [],
            summary: Array.isArray(body.summary) ? body.summary.slice(0, 8) : [],
            notes: Array.isArray(body.notes) ? body.notes.slice(0, 10) : [],
            assets: loadAssets()
          }

          const pdf = await renderReportPdf(payload)
          const safeFile = reportId.replace(/[^a-z0-9-]/g, '_')
          res.writeHead(200, {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="Farzam-Report-${safeFile}.pdf"`,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Length': pdf.length
          })
          res.end(pdf)
        } catch (err) {
          if (err?.message === 'PAYLOAD_TOO_LARGE') return sendJson(res, 413, { error: 'حجم داده گزارش بیش از حد مجاز است.' })
          if (err?.message === 'INVALID_JSON') return sendJson(res, 400, { error: 'ساختار داده ارسالی نامعتبر است.' })
          sendJson(res, 500, { error: 'خطا در تولید PDF گزارش.' })
        }
      })
    }
  }
}
