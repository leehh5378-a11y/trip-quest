// 대상: src/installLink.ts 의 parseShareLink(홈 화면 앱에서 붙여 넣은 공유 링크 읽기)
import { describe, expect, it } from 'vitest'
import { parseShareLink } from '../installLink'

const ID = 'AKfycbTEST_only-1234567890abcdefXYZ'

describe('parseShareLink', () => {
  it('앱 공유 링크·앞뒤 공백·다른 해시 값이 있어도 배포 ID 를 꺼낸다', () => {
    expect(parseShareLink(`https://example.github.io/trip-quest/#k=${ID}`)).toBe(ID)
    expect(parseShareLink(`  https://example.github.io/trip-quest/#x=1&k=${ID}\n`)).toBe(ID)
  })
  it('Apps Script 주소나 ID 만 붙여 넣어도 된다', () => {
    expect(parseShareLink(`https://script.google.com/macros/s/${ID}/exec`)).toBe(ID)
    expect(parseShareLink(ID)).toBe(ID)
  })
  it('알아볼 수 없는 값은 null', () => {
    expect(parseShareLink('')).toBeNull()
    expect(parseShareLink('https://example.com/')).toBeNull()
    expect(parseShareLink('#k=짧음')).toBeNull()
    expect(parseShareLink('<script>alert(1)</script>')).toBeNull()
  })
})
