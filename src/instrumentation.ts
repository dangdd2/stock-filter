/** Chạy cùng máy chủ: ghi số khối ngoại mỗi phút, không cần mở trình duyệt. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { recordForeign } = await import('@/lib/foreignIntraday');
  const run = () => recordForeign().catch(e => console.warn('Ghi khối ngoại trong phiên lỗi', e));
  run();
  setInterval(run, 60_000).unref();
}
