"use client";

import { useEffect, useState } from 'react';

/** Tải JSON, giữ kết quả theo đúng url để không hiện nhầm dữ liệu của tab trước. */
export function useJson<T>(url: string) {
  const [state, setState] = useState<{ url: string; data?: T; failed?: boolean }>({ url });
  useEffect(() => {
    let alive = true;
    fetch(url)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(data => { if (alive) setState({ url, data }); })
      .catch(() => { if (alive) setState({ url, failed: true }); });
    return () => { alive = false; };
  }, [url]);
  return state.url === url ? state : { url, data: undefined, failed: false };
}
