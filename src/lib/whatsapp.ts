export function formatPhoneForWhatsApp(phone: string, defaultCountryCode = '966'): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `${defaultCountryCode}${digits.slice(1)}`;
  return digits;
}

export function buildAppointmentWhatsAppUrl(params: {
  phone: string;
  clientName?: string | null;
  clinicName?: string | null;
  serviceName?: string | null;
  date?: string | null;
  time?: string | null;
  defaultCountryCode?: string;
}): string {
  const formattedPhone = formatPhoneForWhatsApp(params.phone, params.defaultCountryCode);
  if (!formattedPhone) return '';

  const lines = [
    `مرحباً ${params.clientName?.trim() || 'عزيزنا المراجع'}،`,
    `نذكّركم بموعدكم القادم${params.clinicName ? ` في ${params.clinicName}` : ''}:`,
    params.serviceName ? `• الخدمة: ${params.serviceName}` : '',
    params.date ? `• التاريخ: ${params.date}` : '',
    params.time ? `• الوقت: ${params.time}` : '',
    'نتطلع لخدمتكم، ولأي استفسار يسعدنا تواصلكم معنا.'
  ].filter(Boolean);

  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}
