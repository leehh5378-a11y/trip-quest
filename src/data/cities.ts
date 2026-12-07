/**
 * 일본 여행 도시 사전(STEP 1 검색·카드). 우리 자료라서 계속 늘려도 된다.
 * id 는 초안·여행에 저장되는 표준 지역 ID. 한 번 정한 id 는 바꾸지 않는다.
 * 좌표는 도심(대표 역) 대략 위치. pref 는 같은 이름 지역을 구분할 때 함께 보여 준다.
 * main: 홈·STEP 1 인기 여행지 카드에 나오는 기본 지원 여행지.
 */
export interface City {
  id: string
  ko: string
  en: string
  ja: string
  /** 도·도·부·현 */
  pref: string
  lat: number
  lng: number
  main?: boolean
  /** 다른 이름(검색용) */
  aka?: string[]
}

export const CITIES: City[] = [
  { id: 'tokyo', ko: '도쿄', en: 'Tokyo', ja: '東京', pref: '도쿄도', lat: 35.681, lng: 139.767, main: true },
  { id: 'osaka', ko: '오사카', en: 'Osaka', ja: '大阪', pref: '오사카부', lat: 34.702, lng: 135.495, main: true },
  { id: 'fukuoka', ko: '후쿠오카', en: 'Fukuoka', ja: '福岡', pref: '후쿠오카현', lat: 33.59, lng: 130.402, main: true, aka: ['하카타'] },
  { id: 'kyoto', ko: '교토', en: 'Kyoto', ja: '京都', pref: '교토부', lat: 34.985, lng: 135.758, main: true },
  { id: 'sapporo', ko: '삿포로', en: 'Sapporo', ja: '札幌', pref: '홋카이도', lat: 43.069, lng: 141.351, main: true },
  { id: 'okinawa', ko: '오키나와', en: 'Okinawa', ja: '沖縄', pref: '오키나와현', lat: 26.212, lng: 127.679, main: true, aka: ['나하'] },
  { id: 'nagoya', ko: '나고야', en: 'Nagoya', ja: '名古屋', pref: '아이치현', lat: 35.17, lng: 136.882 },
  { id: 'kobe', ko: '고베', en: 'Kobe', ja: '神戸', pref: '효고현', lat: 34.69, lng: 135.196 },
  { id: 'nara', ko: '나라', en: 'Nara', ja: '奈良', pref: '나라현', lat: 34.685, lng: 135.805 },
  { id: 'yufuin', ko: '유후인', en: 'Yufuin', ja: '由布院', pref: '오이타현', lat: 33.263, lng: 131.356, aka: ['유후'] },
  { id: 'beppu', ko: '벳푸', en: 'Beppu', ja: '別府', pref: '오이타현', lat: 33.279, lng: 131.5 },
  { id: 'nagasaki', ko: '나가사키', en: 'Nagasaki', ja: '長崎', pref: '나가사키현', lat: 32.75, lng: 129.877 },
  { id: 'hiroshima', ko: '히로시마', en: 'Hiroshima', ja: '広島', pref: '히로시마현', lat: 34.397, lng: 132.475 },
  { id: 'kanazawa', ko: '가나자와', en: 'Kanazawa', ja: '金沢', pref: '이시카와현', lat: 36.578, lng: 136.648 },
  { id: 'hakone', ko: '하코네', en: 'Hakone', ja: '箱根', pref: '가나가와현', lat: 35.232, lng: 139.107 },
  { id: 'okayama', ko: '오카야마', en: 'Okayama', ja: '岡山', pref: '오카야마현', lat: 34.666, lng: 133.918 },
  { id: 'kurashiki', ko: '구라시키', en: 'Kurashiki', ja: '倉敷', pref: '오카야마현', lat: 34.596, lng: 133.772 },
  { id: 'yokohama', ko: '요코하마', en: 'Yokohama', ja: '横浜', pref: '가나가와현', lat: 35.466, lng: 139.622 },
  { id: 'kamakura', ko: '가마쿠라', en: 'Kamakura', ja: '鎌倉', pref: '가나가와현', lat: 35.319, lng: 139.551 },
  { id: 'nikko', ko: '닛코', en: 'Nikko', ja: '日光', pref: '도치기현', lat: 36.75, lng: 139.598 },
  { id: 'kawagoe', ko: '가와고에', en: 'Kawagoe', ja: '川越', pref: '사이타마현', lat: 35.909, lng: 139.483 },
  { id: 'kawaguchiko', ko: '가와구치코', en: 'Kawaguchiko', ja: '河口湖', pref: '야마나시현', lat: 35.498, lng: 138.769, aka: ['후지산', '후지 5호'] },
  { id: 'sendai', ko: '센다이', en: 'Sendai', ja: '仙台', pref: '미야기현', lat: 38.26, lng: 140.882 },
  { id: 'hakodate', ko: '하코다테', en: 'Hakodate', ja: '函館', pref: '홋카이도', lat: 41.774, lng: 140.726 },
  { id: 'otaru', ko: '오타루', en: 'Otaru', ja: '小樽', pref: '홋카이도', lat: 43.198, lng: 140.994 },
  { id: 'furano', ko: '후라노', en: 'Furano', ja: '富良野', pref: '홋카이도', lat: 43.342, lng: 142.383, aka: ['비에이'] },
  { id: 'asahikawa', ko: '아사히카와', en: 'Asahikawa', ja: '旭川', pref: '홋카이도', lat: 43.763, lng: 142.358 },
  { id: 'kushiro', ko: '구시로', en: 'Kushiro', ja: '釧路', pref: '홋카이도', lat: 42.99, lng: 144.382 },
  { id: 'aomori', ko: '아오모리', en: 'Aomori', ja: '青森', pref: '아오모리현', lat: 40.829, lng: 140.734 },
  { id: 'akita', ko: '아키타', en: 'Akita', ja: '秋田', pref: '아키타현', lat: 39.717, lng: 140.129 },
  { id: 'morioka', ko: '모리오카', en: 'Morioka', ja: '盛岡', pref: '이와테현', lat: 39.702, lng: 141.137 },
  { id: 'niigata', ko: '니가타', en: 'Niigata', ja: '新潟', pref: '니가타현', lat: 37.912, lng: 139.062 },
  { id: 'matsumoto', ko: '마쓰모토', en: 'Matsumoto', ja: '松本', pref: '나가노현', lat: 36.231, lng: 137.964 },
  { id: 'takayama', ko: '다카야마', en: 'Takayama', ja: '高山', pref: '기후현', lat: 36.141, lng: 137.252 },
  { id: 'shirakawago', ko: '시라카와고', en: 'Shirakawa-go', ja: '白川郷', pref: '기후현', lat: 36.257, lng: 136.906 },
  { id: 'toyama', ko: '도야마', en: 'Toyama', ja: '富山', pref: '도야마현', lat: 36.701, lng: 137.213 },
  { id: 'shizuoka', ko: '시즈오카', en: 'Shizuoka', ja: '静岡', pref: '시즈오카현', lat: 34.972, lng: 138.389 },
  { id: 'ise', ko: '이세', en: 'Ise', ja: '伊勢', pref: '미에현', lat: 34.487, lng: 136.709 },
  { id: 'shirahama', ko: '시라하마', en: 'Shirahama', ja: '白浜', pref: '와카야마현', lat: 33.678, lng: 135.348 },
  { id: 'himeji', ko: '히메지', en: 'Himeji', ja: '姫路', pref: '효고현', lat: 34.827, lng: 134.691 },
  { id: 'uji', ko: '우지', en: 'Uji', ja: '宇治', pref: '교토부', lat: 34.884, lng: 135.8 },
  { id: 'miyajima', ko: '미야지마', en: 'Miyajima', ja: '宮島', pref: '히로시마현', lat: 34.296, lng: 132.32, aka: ['이쓰쿠시마'] },
  { id: 'takamatsu', ko: '다카마쓰', en: 'Takamatsu', ja: '高松', pref: '가가와현', lat: 34.35, lng: 134.047 },
  { id: 'naoshima', ko: '나오시마', en: 'Naoshima', ja: '直島', pref: '가가와현', lat: 34.46, lng: 133.995 },
  { id: 'matsuyama', ko: '마쓰야마', en: 'Matsuyama', ja: '松山', pref: '에히메현', lat: 33.839, lng: 132.766 },
  { id: 'kochi', ko: '고치', en: 'Kochi', ja: '高知', pref: '고치현', lat: 33.559, lng: 133.531 },
  { id: 'tokushima', ko: '도쿠시마', en: 'Tokushima', ja: '徳島', pref: '도쿠시마현', lat: 34.07, lng: 134.555 },
  { id: 'tottori', ko: '돗토리', en: 'Tottori', ja: '鳥取', pref: '돗토리현', lat: 35.494, lng: 134.226 },
  { id: 'matsue', ko: '마쓰에', en: 'Matsue', ja: '松江', pref: '시마네현', lat: 35.468, lng: 133.049 },
  { id: 'kitakyushu', ko: '기타큐슈', en: 'Kitakyushu', ja: '北九州', pref: '후쿠오카현', lat: 33.884, lng: 130.883, aka: ['모지코', '고쿠라'] },
  { id: 'kumamoto', ko: '구마모토', en: 'Kumamoto', ja: '熊本', pref: '구마모토현', lat: 32.79, lng: 130.689 },
  { id: 'kagoshima', ko: '가고시마', en: 'Kagoshima', ja: '鹿児島', pref: '가고시마현', lat: 31.584, lng: 130.541 },
  { id: 'miyazaki', ko: '미야자키', en: 'Miyazaki', ja: '宮崎', pref: '미야자키현', lat: 31.912, lng: 131.424 },
  { id: 'saga', ko: '사가', en: 'Saga', ja: '佐賀', pref: '사가현', lat: 33.264, lng: 130.301 },
  { id: 'ishigaki', ko: '이시가키', en: 'Ishigaki', ja: '石垣', pref: '오키나와현', lat: 24.34, lng: 124.156 },
  { id: 'miyakojima', ko: '미야코지마', en: 'Miyakojima', ja: '宮古島', pref: '오키나와현', lat: 24.806, lng: 125.281, aka: ['미야코'] },
]
