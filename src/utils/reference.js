// ---------- Название товара-референса для ссылки в «Подробнее о нише» ----------
// Берётся название, которое отдаёт сервер (reference_title); если его нет - запасной вариант
// из адреса карточки: «noski-nihol-cotton-5-par-3649368782» -> «Noski nihol cotton 5 par».
import { capitalize } from './text';

function titleFromUrl(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const slug = parts[parts.length - 1] || '';
    const words = decodeURIComponent(slug).replace(/-\d+$/, '').replace(/[-_]+/g, ' ').trim();
    return words ? capitalize(words) : '';
  } catch {
    return '';
  }
}

export function referenceTitle(niche) {
  return niche.reference_title || titleFromUrl(niche.reference_url || '') || niche.reference_url || '';
}
