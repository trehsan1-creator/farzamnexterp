/**
 * Single source of truth for Persian display labels of standard Frappe HRMS v15
 * seed names (Salary Components, Leave Types, Employment Types, Departments).
 *
 * Display-only: never alter underlying ERPNext/HRMS document names in API calls.
 */

import { stripCompanyAbbr } from './accountingLabels.ts'

export const SALARY_COMPONENT_FA: Record<string, string> = {
  'Basic': 'حقوق پایه',
  'Basic Salary': 'حقوق پایه',
  'Arrear': 'معوقات حقوق',
  'Income Tax': 'مالیات بر درآمد',
  'Leave Encashment': 'بازخرید مرخصی',
  'House Rent Allowance': 'حق مسکن',
  'Food Allowance': 'بن خواربار',
  'Transport Allowance': 'ایاب‌وذهاب',
  'Medical Allowance': 'کمک‌هزینه درمان',
  'Overtime': 'اضافه‌کاری',
  'Bonus': 'پاداش',
  'Commission': 'پورسانت',
  'Gratuity': 'سنوات پایان خدمت',
  'Provident Fund': 'بیمه تأمین اجتماعی',
  'Professional Tax': 'مالیات شغلی'
}

export const LEAVE_TYPE_FA: Record<string, string> = {
  'Leave Without Pay': 'مرخصی بدون حقوق',
  'Privilege Leave': 'مرخصی استحقاقی',
  'Sick Leave': 'مرخصی استعلاجی',
  'Compensatory Off': 'مرخصی جبرانی',
  'Casual Leave': 'مرخصی موردی'
}

export const EMPLOYMENT_TYPE_FA: Record<string, string> = {
  'Full-time': 'تمام‌وقت',
  'Part-time': 'پاره‌وقت',
  'Contract': 'قراردادی',
  'Probation': 'دورهٔ آزمایشی',
  'Commission': 'پورسانتی',
  'Piecework': 'کارمزدی',
  'Intern': 'کارآموز',
  'Apprentice': 'کارورز'
}

export const DEPARTMENT_NAME_FA: Record<string, string> = {
  'All Departments': 'همه واحدها',
  'Accounts': 'حسابداری و مالی',
  'Customer Service': 'خدمات مشتریان',
  'Dispatch': 'ارسال و لجستیک',
  'Human Resources': 'منابع انسانی',
  'Legal': 'حقوقی',
  'Management': 'مدیریت',
  'Marketing': 'بازاریابی',
  'Operations': 'عملیات',
  'Production': 'تولید و فنی',
  'Purchase': 'خرید و تدارکات',
  'Quality Management': 'کنترل کیفیت',
  'Research & Development': 'تحقیق و توسعه',
  'Sales': 'فروش'
}

export function translateSalaryComponentName(raw: string | null | undefined): string {
  const val = (raw ?? '').trim()
  if (!val) return ''
  return SALARY_COMPONENT_FA[val] ?? val
}

export function translateLeaveTypeName(raw: string | null | undefined): string {
  const val = (raw ?? '').trim()
  if (!val) return ''
  return LEAVE_TYPE_FA[val] ?? val
}

export function translateEmploymentTypeName(raw: string | null | undefined): string {
  const val = (raw ?? '').trim()
  if (!val) return ''
  return EMPLOYMENT_TYPE_FA[val] ?? val
}

export function translateDepartmentName(raw: string | null | undefined): string {
  const val = (raw ?? '').trim()
  if (!val) return ''
  const stripped = stripCompanyAbbr(val)
  return DEPARTMENT_NAME_FA[stripped] ?? stripped
}
