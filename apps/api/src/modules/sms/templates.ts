export interface SmsTemplateContext {
  tenantName: string;
  studentName: string;
  guardianName?: string | null;
  groupName?: string | null;
  date?: string | null;
  monthLabel?: string | null;
  customBody?: string | null;
}

const HEADER = (tenant: string) => `— ${tenant}`;

export function absenceMessage(context: SmsTemplateContext): string {
  return `حضرتك، ${context.studentName} غاب النهاردة ${context.date ?? ''} عن حصة ${context.groupName ?? ''}. ${HEADER(context.tenantName)}`;
}

export function lateMessage(context: SmsTemplateContext): string {
  return `حضرتك، ${context.studentName} وصل متأخر النهاردة ${context.date ?? ''} عن حصة ${context.groupName ?? ''}. ${HEADER(context.tenantName)}`;
}

export function paymentReminderMessage(context: SmsTemplateContext): string {
  return `تذكير: اشتراك ${context.studentName} لشهر ${context.monthLabel ?? 'الحالي'} لسه غير مسدد. ${HEADER(context.tenantName)}`;
}

export function announcementMessage(context: SmsTemplateContext): string {
  return `${context.customBody ?? ''} ${HEADER(context.tenantName)}`.trim();
}
