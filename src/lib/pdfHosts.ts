// Tên miền được phép tải PDF qua proxy (chặn SSRF).
const HOSTS = ['vndirect.com.vn', 'simplize.vn', 'hsx.vn', 'hnx.vn', 'vietstock.vn', 'cafef.vn', 'cafefcdn.com', 'cafefnew.mediacdn.vn', 'ssc.gov.vn'];

export function isAllowedPdfUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.port && HOSTS.some(h => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
