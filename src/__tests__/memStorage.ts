/** 테스트용 localStorage 대역. quota 를 주면 그 글자 수를 넘는 쓰기는 실패한다. */
export function memStorage(quota = Infinity): Storage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => {
      if (v.length > quota) throw new DOMException('QuotaExceededError')
      data.set(k, String(v))
    },
  }
}
