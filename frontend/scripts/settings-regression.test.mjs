import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SETTINGS_SECTIONS,
  SUGGESTED_FARZAM_ROLES,
  checkUserToggleSafety,
  filterSettingsSections,
  pickAllowedCompanyPatch
} from '../src/services/settingsService.ts'

test('SETTINGS_SECTIONS registers all 10 required unique categories', () => {
  assert.equal(SETTINGS_SECTIONS.length, 10)
  const ids = new Set(SETTINGS_SECTIONS.map(s => s.id))
  assert.equal(ids.size, 10)
  for (const expected of ['organization', 'users', 'general', 'finance', 'commerce', 'inventory', 'treasury', 'hr', 'print', 'system']) {
    assert.equal(ids.has(expected), true, `Missing section: ${expected}`)
  }
})

test('filterSettingsSections matches Persian titles, descriptions, and keywords', () => {
  const taxMatches = filterSettingsSections(SETTINGS_SECTIONS, 'مالیات')
  assert.ok(taxMatches.some(s => s.id === 'finance'))
  assert.ok(taxMatches.some(s => s.id === 'hr'))

  const printMatches = filterSettingsSections(SETTINGS_SECTIONS, 'WeasyPrint')
  assert.equal(printMatches.length, 0) // keywords are pure Persian
  const pdfMatches = filterSettingsSections(SETTINGS_SECTIONS, 'PDF')
  assert.ok(pdfMatches.some(s => s.id === 'print'))

  assert.equal(filterSettingsSections(SETTINGS_SECTIONS, '').length, 10)
})

test('checkUserToggleSafety blocks disabling self or last active System Manager', () => {
  const selfErr = checkUserToggleSafety({
    targetEmail: 'admin@farzam.local',
    currentUserEmail: 'admin@farzam.local',
    targetIsSystemManager: true,
    activeSystemManagerCount: 2,
    nextEnabled: false
  })
  assert.ok(selfErr)
  assert.match(selfErr, /فعلی خودتان/)

  const lastMgrErr = checkUserToggleSafety({
    targetEmail: 'other@farzam.local',
    currentUserEmail: 'admin@farzam.local',
    targetIsSystemManager: true,
    activeSystemManagerCount: 1,
    nextEnabled: false
  })
  assert.ok(lastMgrErr)
  assert.match(lastMgrErr, /آخرین مدیر سیستم/)

  assert.equal(checkUserToggleSafety({
    targetEmail: 'user@farzam.local',
    currentUserEmail: 'admin@farzam.local',
    targetIsSystemManager: false,
    activeSystemManagerCount: 1,
    nextEnabled: false
  }), null)

  assert.equal(checkUserToggleSafety({
    targetEmail: 'other@farzam.local',
    currentUserEmail: 'admin@farzam.local',
    targetIsSystemManager: true,
    activeSystemManagerCount: 1,
    nextEnabled: true
  }), null)
})

test('pickAllowedCompanyPatch strips disallowed keys such as currency, country, and abbr', () => {
  const patch = pickAllowedCompanyPatch({
    tax_id: ' 1234567890 ',
    phone_no: '021-88000000',
    email: 'info@farzam.ir',
    default_currency: 'USD',
    country: 'Other',
    abbr: 'BAD'
  })
  assert.deepEqual(patch, {
    tax_id: '1234567890',
    phone_no: '021-88000000',
    email: 'info@farzam.ir'
  })
  assert.equal('default_currency' in patch, false)
  assert.equal('country' in patch, false)
  assert.equal('abbr' in patch, false)
})

test('SUGGESTED_FARZAM_ROLES contains all 9 future organizational role references', () => {
  assert.equal(SUGGESTED_FARZAM_ROLES.length, 9)
  assert.ok(SUGGESTED_FARZAM_ROLES.includes('مدیرعامل'))
  assert.ok(SUGGESTED_FARZAM_ROLES.includes('کاربر مشاهده‌گر'))
})
