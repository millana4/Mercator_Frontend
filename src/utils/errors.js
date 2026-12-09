// ---------- Текст ошибки ответа API: detail бывает строкой или списком (ошибки проверки полей) ----------
export function apiErrorText(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d?.msg).filter(Boolean).join('; ') || fallback;
  }
  return fallback;
}
