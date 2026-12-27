import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'
import { farzamSignatureInvoicePlugin } from './scripts/signature-invoice-middleware.mjs'
import { farzamPayslipPlugin } from './scripts/payslip-middleware.mjs'
import { farzamReportPdfPlugin } from './scripts/report-pdf-middleware.mjs'

const FRAPPE_TARGET = 'http://127.0.0.1:8080'
const FRAPPE_SITE = 'farzam.localhost'
const motionMenu = 'rounded-fz-menu fz-motion-menu fz-raised-surface'

export default defineConfig({
  plugins: [
    farzamSignatureInvoicePlugin(),
    farzamPayslipPlugin(),
    farzamReportPdfPlugin(),
    vue(),
    ui({
      icon: {
        clientBundle: {
          scan: true,
          // Explicit safeguard for icons skipped by static regex scanners (e.g. `type`)
          icons: [
            'i-lucide-type', 'i-lucide-palette', 'i-lucide-activity', 'i-lucide-users', 'i-lucide-truck',
            'i-lucide-package', 'i-lucide-trash', 'i-lucide-layout-grid',
            'i-lucide-shopping-cart', 'i-lucide-package-check', 'i-lucide-receipt-text',
            'i-lucide-warehouse', 'i-lucide-boxes', 'i-lucide-scan-barcode', 'i-lucide-arrow-down-up',
            'i-lucide-history', 'i-lucide-package-plus', 'i-lucide-package-minus', 'i-lucide-arrow-left-right',
            'i-lucide-clipboard-check', 'i-lucide-undo-2', 'i-lucide-bell-ring',
            'i-lucide-list-ordered', 'i-lucide-file-text', 'i-lucide-refresh-cw', 'i-lucide-chevron-left',
            'i-lucide-receipt', 'i-lucide-printer', 'i-lucide-rotate-ccw', 'i-lucide-list-checks', 'i-lucide-banknote',
            'i-lucide-file-down', 'i-lucide-sliders-horizontal', 'i-lucide-zoom-in', 'i-lucide-zoom-out',
            'i-lucide-eye', 'i-lucide-chevron-down',
            'i-lucide-landmark', 'i-lucide-wallet', 'i-lucide-arrow-down-left', 'i-lucide-arrow-up-right',
            'i-lucide-calendar-clock', 'i-lucide-scale', 'i-lucide-settings', 'i-lucide-paperclip',
            'i-lucide-shield-alert', 'i-lucide-badge-check', 'i-lucide-coins', 'i-lucide-credit-card',
            'i-lucide-eye-off', 'i-lucide-file-spreadsheet', 'i-lucide-building-2', 'i-lucide-file-signature',
            'i-lucide-notebook-pen', 'i-lucide-upload', 'i-lucide-download', 'i-lucide-chevron-up',
            'i-lucide-id-card', 'i-lucide-user-plus', 'i-lucide-calendar-check', 'i-lucide-calendar-plus',
            'i-lucide-briefcase', 'i-lucide-user', 'i-lucide-calculator', 'i-lucide-settings-2',
            'i-lucide-trash-2', 'i-lucide-check', 'i-lucide-pencil', 'i-lucide-plus', 'i-lucide-search',
            'i-lucide-chevron-right', 'i-lucide-layout-dashboard',
            'i-lucide-bar-chart-3', 'i-lucide-trending-up', 'i-lucide-clock', 'i-lucide-book-open',
            'i-lucide-waves', 'i-lucide-file-check', 'i-lucide-file-x',
            'i-lucide-shield-check', 'i-lucide-server', 'i-lucide-key-round', 'i-lucide-user-x',
            'i-lucide-user-check', 'i-lucide-arrow-left', 'i-lucide-sun', 'i-lucide-moon'
          ]
        }
      },
      ui: {
        colors: {
          neutral: 'slate',
          warning: 'amber'
        },
        button: {
          slots: { base: 'rounded-fz-control fz-motion-feedback' }
        },
        input: {
          slots: { base: 'rounded-fz-control fz-motion-feedback' }
        },
        textarea: {
          slots: { base: 'rounded-fz-control fz-motion-feedback' }
        },
        select: {
          slots: { base: 'rounded-fz-control fz-motion-feedback', content: motionMenu }
        },
        selectMenu: {
          slots: { base: 'rounded-fz-control fz-motion-feedback', content: motionMenu }
        },
        popover: {
          slots: { content: motionMenu }
        },
        tooltip: {
          slots: { content: 'fz-motion-menu' }
        },
        card: {
          slots: { root: 'fz-card rounded-fz-panel ring-0', header: 'border-default', footer: 'border-default' }
        },
        dropdownMenu: {
          slots: { content: motionMenu }
        },
        modal: {
          slots: { content: 'rounded-fz-panel fz-motion-menu fz-raised-surface fz-viewport-dialog z-50', overlay: 'fz-motion-backdrop fz-overlay z-40' }
        },
        drawer: {
          slots: { content: 'rounded-t-fz-sheet fz-motion-sheet fz-raised-surface z-50', container: 'pb-[max(1rem,env(safe-area-inset-bottom))]', overlay: 'fz-motion-sheet fz-overlay z-40' }
        },
        commandPalette: {
          slots: { item: 'data-highlighted:before:bg-accented' }
        },
        tabs: {
          slots: {
            list: 'rounded-fz-menu',
            indicator: 'rounded-fz-control fz-motion-slider',
            trigger: 'rounded-fz-control fz-motion-feedback'
          }
        },
        badge: {
          slots: { base: 'rounded-full' }
        },
        switch: {
          slots: { base: 'fz-motion-feedback', thumb: 'fz-motion-slider' }
        },
        checkbox: {
          slots: { base: 'fz-motion-feedback' }
        },
        radioGroup: {
          slots: { base: 'fz-motion-feedback' }
        },
        table: {
          slots: { th: 'bg-muted text-start p-2', td: 'text-start p-2' }
        },
        alert: {
          slots: {
            root: 'rounded-fz-control items-start text-start fz-notice-in',
            wrapper: 'min-w-0 flex-1 flex flex-col items-start text-start',
            title: 'w-full text-start',
            description: 'w-full text-start'
          }
        }
      }
    })
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts: [
      'desktop-0i6g9qu.tail712f62.ts.net',
      '.trycloudflare.com'
    ],
    proxy: {
      '/api': {
        target: FRAPPE_TARGET,
        changeOrigin: false,
        headers: {
          'X-Frappe-Site-Name': FRAPPE_SITE
        }
      },
      // Namespaced proxy for Frappe HTML/boot pages (e.g. fetching session CSRF token)
      // so it never collides with SPA routes like /app or /login.
      '/__frappe': {
        target: FRAPPE_TARGET,
        changeOrigin: false,
        rewrite: path => path.replace(/^\/__frappe/, ''),
        headers: {
          'X-Frappe-Site-Name': FRAPPE_SITE
        }
      },
      // ERPNext file serving: preserve session cookies, and let Frappe enforce private-file access.
      '/files': {
        target: FRAPPE_TARGET,
        changeOrigin: false,
        headers: {
          'X-Frappe-Site-Name': FRAPPE_SITE
        }
      },
      '/private/files': {
        target: FRAPPE_TARGET,
        changeOrigin: false,
        headers: {
          'X-Frappe-Site-Name': FRAPPE_SITE
        }
      }
    }
  }
})