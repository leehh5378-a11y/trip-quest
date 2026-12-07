import type { Kind, Place, Trip } from './types'

const g = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`

type Row = [string, string, Kind, string, string, string, number, number, string?]
const P = (day: number, i: number, r: Row): Place => ({
  id: `d${day}-${i + 1}`,
  time: r[0],
  kind: r[2],
  name: r[3],
  localName: r[4],
  memo: r[5],
  lat: r[6],
  lng: r[7],
  mapUrl: r[8] ? g(r[8]) : undefined,
})

const day1: Row[] = [
  ['10:00', '', 'flight', '후쿠오카공항 도착', '福岡空港 国際線', '입국 후 버스나 지하철로 하카타역까지 이동.', 33.585, 130.45, 'Fukuoka Airport International Terminal'],
  ['11:00', '', 'train', '하카타역', '博多駅', '역 코인 로커에 짐 맡기고 가볍게 출발.', 33.5897, 130.4207, 'Hakata Station'],
  ['12:00', '', 'food', '점심 · 캐널시티 라멘', 'キャナルシティ博多', '쇼핑몰 안 라멘 스타디움에서 돈코쓰 라멘. 식사 후 쇼핑몰 구경.', 33.5897, 130.411, 'Canal City Hakata'],
  ['15:00', '', 'stay', '숙소 체크인', '中洲 부근', '짐 찾아서 체크인 후 잠깐 휴식.', 33.5935, 130.406],
  ['19:00', '', 'food', '저녁 · 나카스 포장마차', '中洲屋台', '강변 야타이에서 꼬치와 라멘. 자리가 좁으니 일찍 가기.', 33.5925, 130.405, 'Nakasu Yatai Fukuoka'],
]
const day2: Row[] = [
  ['09:30', '', 'train', '니시테쓰 후쿠오카(텐진)역', '西鉄福岡(天神)駅', '니시테쓰 전철로 다자이후까지. 중간에 갈아타는지 미리 확인.', 33.5878, 130.399, 'Nishitetsu Fukuoka Tenjin Station'],
  ['10:30', '', 'sight', '다자이후 텐만구', '太宰府天満宮', '학문의 신을 모신 신사. 오전에 가면 덜 붐벼요.', 33.5215, 130.5349, 'Dazaifu Tenmangu'],
  ['12:00', '', 'food', '점심 · 참배길 간식', '参道', '참배길 가게에서 우메가에모치(구운 찹쌀떡) 맛보기.', 33.5195, 130.533],
  ['13:30', '', 'sight', '규슈 국립박물관', '九州国立博物館', '신사 옆 연결 통로로 바로 이동. 1~2시간 잡기.', 33.5181, 130.5383, 'Kyushu National Museum'],
  ['19:00', '', 'food', '저녁 · 모쓰나베', 'もつ鍋', '곱창 전골. 마지막에 짬뽕면 넣어 마무리.', 33.591, 130.399],
]
const day3: Row[] = [
  ['09:30', '', 'sight', '오호리 공원', '大濠公園', '호수 한 바퀴 산책. 근처 후쿠오카성 터도 함께.', 33.5862, 130.3765, 'Ohori Park'],
  ['12:00', '', 'food', '점심 · 멘타이코 정식', '明太子', '후쿠오카 명물 명란젓을 밥과 함께.', 33.5895, 130.3985],
  ['14:00', '', 'sight', '후쿠오카 타워', '福岡タワー', '전망대에서 시내와 바다 한눈에.', 33.5933, 130.3515, 'Fukuoka Tower'],
  ['15:30', '', 'sight', '모모치 해변', 'シーサイドももち', '타워 바로 앞 해변. 해 질 무렵 산책.', 33.5951, 130.353, 'Seaside Momochi Beach'],
  ['17:30', '', 'shop', '텐진 지하상가', '天神地下街', '비 와도 걷기 좋은 지하 쇼핑가.', 33.5905, 130.4, 'Tenjin Underground Shopping Center'],
  ['19:00', '', 'food', '저녁 · 고마사바', 'ごまさば', '참깨 소스에 버무린 고등어회. 이자카야에서 한 잔.', 33.5888, 130.4025],
]
const day4: Row[] = [
  ['10:00', '', 'stay', '숙소 체크아웃', '中洲 부근', '두고 가는 물건 없는지 확인.', 33.5935, 130.406],
  ['10:30', '', 'sight', '구시다 신사', '櫛田神社', '하카타의 오래된 신사. 숙소에서 걸어서 갈 수 있는 거리.', 33.593, 130.4106, 'Kushida Shrine Fukuoka'],
  ['11:30', '', 'shop', '하카타역 기념품 쇼핑', '博多駅', '명란젓, 지역 과자 같은 기념품 정리.', 33.5897, 130.4207],
  ['14:00', '', 'flight', '후쿠오카공항 출발', '福岡空港 国際線', '출발 2시간 전 도착 목표.', 33.585, 130.45],
]

export function sampleTrip(): Trip {
  return {
    title: '후쿠오카 3박 4일',
    tagline: '둘이서 라멘부터 다자이후까지, 겨울 후쿠오카',
    travelers: '둘이서',
    region: '후쿠오카',
    isSample: true,
    routeIsExample: true,
    cover: { image: '', credit: '' },
    days: [
      { date: '2027-01-10', title: '도착일', places: day1.map((r, i) => P(1, i, r)) },
      { date: '2027-01-11', title: '다자이후', places: day2.map((r, i) => P(2, i, r)) },
      { date: '2027-01-12', title: '공원과 바다', places: day3.map((r, i) => P(3, i, r)) },
      { date: '2027-01-13', title: '귀국일', places: day4.map((r, i) => P(4, i, r)) },
    ],
  }
}
