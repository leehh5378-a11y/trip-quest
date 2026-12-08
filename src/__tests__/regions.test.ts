import { describe, expect, it } from 'vitest'
import { cityPlaces, pickAreas, PREF_TAGS } from '../data/places'
import { regionById, regionFromName, searchCities } from '../regions'
import { ART, MISSING_ART } from '../art'
import { CITIES } from '../data/cities'

const ids = (q: string) => searchCities(q).map((r) => r.id)

describe('도시 검색', () => {
  it("'오' 한 글자로 오사카·오키나와·오카야마가 앞에 나온다", () => {
    expect(ids('오').slice(0, 3)).toEqual(['osaka', 'okinawa', 'okayama'])
  })
  it('입력 중인 한글: 자음만, 받침이 다음 글자로 갈 수 있는 경우', () => {
    expect(ids('ㅇ')).toContain('osaka')
    expect(ids('옼')[0]).toBe('okinawa') // 오키…를 치는 중
    expect(ids('삿')[0]).toBe('sapporo')
    expect(ids('사')).toContain('saga')
    expect(ids('후쿠')[0]).toBe('fukuoka')
  })
  it('영문·다른 이름·가운데 글자', () => {
    expect(ids('kyo')[0]).toBe('kyoto')
    expect(ids('나하')[0]).toBe('okinawa')
    expect(ids('나와')).toContain('okinawa')
  })
  it('결과 없음·공백', () => {
    expect(ids('뉴욕')).toEqual([])
    expect(ids('   ')).toEqual([])
  })
  it('이름 속 지역 찾기는 긴 이름 먼저', () => {
    expect(regionFromName('나가사키 2박 3일')?.id).toBe('nagasaki')
    expect(regionFromName('오키나와 3박 4일')?.id).toBe('okinawa')
  })
})

describe('장소 사전(src/data/areas)', () => {
  const cities = ['tokyo', 'osaka', 'fukuoka', 'kyoto', 'sapporo', 'okinawa']
  it('기본 6개 도시 모두 동네 8곳 이상, 태그는 STEP 3 취향 안에서, ID 는 겹치지 않음', () => {
    const ids = new Set<string>()
    for (const c of cities) {
      const cp = cityPlaces(c)!
      expect(cp, c).toBeTruthy()
      expect(cp.areas.length).toBeGreaterThanOrEqual(8)
      const city = regionById(c)!
      for (const a of cp.areas) {
        expect(a.spots.length, a.id).toBeGreaterThan(0)
        for (const x of [a, ...a.spots]) {
          expect(ids.has(x.id), x.id).toBe(false)
          ids.add(x.id)
          for (const t of x.tags) expect(PREF_TAGS, `${x.id}:${t}`).toContain(t)
          // 도시에서 너무 먼 좌표(오타) 잡기
          expect(Math.abs(x.lat - city.lat) + Math.abs(x.lng - city.lng), x.id).toBeLessThan(2)
        }
      }
    }
  })
  it('★바다·노을·카페(오키나와) → 차탄·미하마가 먼저, 바다·노을 장소', () => {
    const { picks, general } = pickAreas('okinawa', ['바다', '노을', '카페'], '바다')
    expect(general).toBe(false)
    expect(picks[0].area.id).toBe('ok-chatan')
    expect(picks[0].matched[0]).toBe('바다')
    expect(picks[0].spot.tags).toEqual(expect.arrayContaining(['바다', '노을']))
  })
  it('취향이 없으면 일반 추천, 자료 없는 도시는 빈 목록', () => {
    expect(pickAreas('tokyo', [], '').general).toBe(true)
    expect(pickAreas('tokyo', [], '').picks).toHaveLength(4)
    expect(pickAreas('nagoya', ['바다'], '').picks).toEqual([])
  })
})

describe('지역 표지·도장 그림', () => {
  it('도시 사전의 모든 지역에 표지가 있고, 사전에 없는 그림 폴더는 없다', () => {
    expect(CITIES.filter((c) => !ART[c.id]?.cover).map((c) => c.id)).toEqual([])
    expect(CITIES.filter((c) => !ART[c.id]?.stamp).map((c) => c.id)).toEqual([])
    expect(Object.keys(ART).filter((id) => !CITIES.some((c) => c.id === id))).toEqual([])
    expect(MISSING_ART).toEqual([])
  })
  it('오키나와는 표지와 함께 장식 그림도 유지한다', () => {
    expect(ART.okinawa.deco).toBeTruthy()
    expect(ART.okinawa.wallet).toBeTruthy()
  })
})
