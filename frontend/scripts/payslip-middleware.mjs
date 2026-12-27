import http from 'node:http'
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../..')
const RENDERER_PATH = path.join(REPO_ROOT, 'print/farzam_payslip/renderer.py')
const BRAND_DIR = path.join(REPO_ROOT, 'frontend/public/brand')

const FRAPPE_ORIGIN = 'http://127.0.0.1:8080'
const FRAPPE_SITE = 'farzam.localhost'
const DOCKER_BACKEND = 'farzam-local-backend-1'
const SAFE_NAME_RE = /^[A-Za-z0-9._\-\u0600-\u06FF /]{1,140}$/

let cachedAssets = null

function loadBrandAssetsOnce() {
  if (cachedAssets) return cachedAssets
  const readB64 = (rel) => {
    const full = path.join(BRAND_DIR, rel)
    return existsSync(full) ? readFileSync(full).toString('base64') : ''
  }
  cachedAssets = {
    font_regular: readB64('fonts/Peyda-Regular.woff2'),
    font_medium: readB64('fonts/Peyda-Medium.woff2'),
    font_semibold: readB64('fonts/Peyda-SemiBold.woff2'),
    font_bold: readB64('fonts/Peyda-Bold.woff2'),
    lockup_dark: readB64('logo/lockup-dark.svg')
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
    }, (resp) => {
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

function runRenderer(mode, payload) {
  return new Promise((resolve, reject) => {
    const pyScript = readFileSync(RENDERER_PATH, 'utf-8')
    const htmlTpl = readFileSync(path.join(REPO_ROOT, 'print/farzam_payslip/farzam_payslip.html'), 'utf-8')
    const wrapper = [
      'import base64, json, pathlib, sys, tempfile',
      'data = json.loads(sys.stdin.read())',
      'd = pathlib.Path(tempfile.mkdtemp())',
      '(d / "farzam_payslip.html").write_text(data["tpl"], encoding="utf-8")',
      '(d / "renderer.py").write_text(data["py"], encoding="utf-8")',
      'sys.path.insert(0, str(d))',
      'import renderer',
      mode === 'pdf'
        ? 'sys.stdout.buffer.write(renderer.render_pdf(data["payload"]))'
        : 'sys.stdout.write(renderer.render_html(data["payload"]))'
    ].join('\n')

    const proc = spawn('docker', [
      'exec', '-i', DOCKER_BACKEND,
      '/home/frappe/frappe-bench/env/bin/python', '-c', wrapper
    ], { stdio: ['pipe', 'pipe', 'pipe'] })
    const out = []
    const err = []
    proc.stdout.on('data', c => out.push(c))
    proc.stderr.on('data', c => err.push(c))
    proc.on('error', reject)
    proc.on('close', code => {
      if (code !== 0) reject(new Error(Buffer.concat(err).toString('utf-8') || `renderer exit ${code}`))
      else resolve(Buffer.concat(out))
    })
    proc.stdin.end(JSON.stringify({ tpl: htmlTpl, py: pyScript, payload }))
  })
}

export function farzamPayslipPlugin() {
  return {
    name: 'farzam-payslip-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || ''
        if (!rawUrl.startsWith('/__farzam_payslip/')) return next()
        const url = new URL(rawUrl, 'http://127.0.0.1')
        const slipName = decodeURIComponent(url.pathname.slice('/__farzam_payslip/'.length))
        const format = url.searchParams.get('format') === 'pdf' ? 'pdf' : 'html'
        const cookie = req.headers.cookie || ''

        if (!SAFE_NAME_RE.test(slipName)) return sendJson(res, 400, { error: 'شماره فیش حقوقی نامعتبر است.' })

        try {
          const userResp = await frappeGet('/api/method/frappe.auth.get_logged_user', cookie)
          if (userResp.status !== 200 || !userResp.data?.message || userResp.data.message === 'Guest') {
            return sendJson(res, 401, { error: 'برای مشاهده فیش حقوقی ابتدا وارد سامانه شوید.' })
          }

          const permQs = new URLSearchParams({ doctype: 'Salary Slip', docname: slipName, perm_type: 'print' })
          const permResp = await frappeGet(`/api/method/frappe.client.has_permission?${permQs}`, cookie)
          if (permResp.status !== 200 || permResp.data?.message?.has_permission !== true) {
            return sendJson(res, 403, { error: 'مجوز مشاهده یا دریافت PDF این فیش حقوقی را ندارید.' })
          }

          const slipResp = await frappeGet(`/api/resource/Salary%20Slip/${encodeURIComponent(slipName)}`, cookie)
          if (slipResp.status !== 200 || !slipResp.data?.data) {
            return sendJson(res, slipResp.status === 404 ? 404 : 403, { error: 'فیش حقوقی یافت نشد یا دسترسی مجاز نیست.' })
          }
          const slip = slipResp.data.data
          let employee = {}
          if (slip.employee) {
            const empResp = await frappeGet(`/api/resource/Employee/${encodeURIComponent(slip.employee)}`, cookie)
            if (empResp.status === 200 && empResp.data?.data) employee = empResp.data.data
          }

          const payload = {
            slip,
            employee,
            company_name: slip.company || 'شرکت آتی فرزام ایرانیان',
            generated_date: new Date().toISOString().slice(0, 10),
            assets: loadBrandAssetsOnce()
          }
          const buf = await runRenderer(format, payload)
          if (format === 'pdf') {
            const safeFile = slipName.replace(/[^A-Za-z0-9._-]/g, '_')
            res.writeHead(200, {
              'Content-Type': 'application/pdf',
              'Content-Disposition': `attachment; filename="Farzam-Payslip-${safeFile}.pdf"`,
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
              'Content-Length': buf.length
            })
            res.end(buf)
          } else {
            res.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
              'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline' data:; img-src data:; font-src data:;",
              'Content-Length': buf.length
            })
            res.end(buf)
          }
        } catch (err) {
          sendJson(res, 500, { error: 'خطا در تولید فیش حقوقی.', detail: err instanceof Error ? err.message : String(err) })
        }
      })
    }
  }
}
