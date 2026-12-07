import type { Rec } from './types'

/**
 * 후쿠오카 추천 목록 (직접 고른 목록).
 * 좌표는 대략 위치라서 지도 링크(이름 검색)로 정확한 곳을 확인한다.
 * 영업시간·휴무·가격은 자주 바뀌므로 넣지 않는다.
 */
export const FUKUOKA: Rec[] = [
  // ── 하카타 ──
  { id: 'fk-kushida', area: '하카타', kind: 'sight', name: '구시다 신사', localName: '櫛田神社', lat: 33.593, lng: 130.4106, slots: ['morning', 'afternoon'], tags: ['역사', '산책'], stay: 40, memo: '하카타의 수호 신사. 기온 야마카사 장식 가마를 볼 수 있어요.' },
  { id: 'fk-tochoji', area: '하카타', kind: 'sight', name: '도초지', localName: '東長寺', lat: 33.5958, lng: 130.414, slots: ['morning', 'afternoon'], tags: ['역사', '조용한'], stay: 40, memo: '큰 목조 좌불이 있는 절. 하카타역에서 걸어갈 만한 거리.' },
  { id: 'fk-shofukuji', area: '하카타', kind: 'sight', name: '쇼후쿠지', localName: '聖福寺', lat: 33.5964, lng: 130.4135, slots: ['morning', 'afternoon'], tags: ['역사', '조용한', '산책'], stay: 30, memo: '일본 최초의 선종 사찰로 알려진 곳. 경내 산책이 한적해요.' },
  { id: 'fk-canal', area: '하카타', kind: 'shop', name: '캐널시티 하카타', localName: 'キャナルシティ博多', lat: 33.5897, lng: 130.411, slots: ['afternoon', 'night'], tags: ['쇼핑', '비 오는 날'], stay: 120, memo: '운하가 흐르는 대형 쇼핑몰. 분수 쇼와 라멘 스타디움.' },
  { id: 'fk-amu', area: '하카타', kind: 'shop', name: '하카타역 아뮤 플라자', localName: 'アミュプラザ博多', lat: 33.59, lng: 130.4205, slots: ['afternoon', 'night'], tags: ['쇼핑', '기념품', '비 오는 날'], stay: 90, memo: '역 빌딩 쇼핑몰. 옥상 정원과 식당가도 있어요.' },
  { id: 'fk-gion-tetsunabe', area: '하카타', kind: 'food', name: '하카타 기온 테츠나베', localName: '博多祇園鉄なべ', lat: 33.5935, lng: 130.4115, slots: ['dinner'], tags: ['맛집', '교자'], stay: 60, memo: '철판에 구워 나오는 한입 교자 전문점. 줄이 생기기 쉬워요.' },
  { id: 'fk-issou', area: '하카타', kind: 'food', name: '하카타 잇소우', localName: '博多一双 博多駅東本店', lat: 33.5885, lng: 130.4245, slots: ['lunch', 'dinner'], tags: ['맛집', '라멘'], stay: 50, memo: '진한 거품 돈코쓰 라멘으로 유명한 곳. 하카타역 동쪽.' },
  { id: 'fk-hakata-souvenir', area: '하카타', kind: 'shop', name: '하카타역 기념품 거리 (마잉구)', localName: 'マイング', lat: 33.5897, lng: 130.4203, slots: ['morning', 'afternoon'], tags: ['기념품', '쇼핑'], stay: 40, memo: '명란젓·과자 등 후쿠오카 기념품을 한곳에서.' },

  // ── 나카스 ──
  { id: 'fk-nakasu-yatai', area: '나카스', kind: 'food', name: '나카스 포장마차 거리', localName: '中洲屋台', lat: 33.5925, lng: 130.405, slots: ['night'], tags: ['야타이', '야경', '맛집'], stay: 90, memo: '강변을 따라 서는 포장마차. 저녁 늦게 열고 날씨에 따라 쉬어요.' },
  { id: 'fk-ichiran', area: '나카스', kind: 'food', name: '이치란 본점', localName: '一蘭 本社総本店', lat: 33.5925, lng: 130.4065, slots: ['lunch', 'dinner', 'night'], tags: ['라멘', '맛집'], stay: 45, memo: '1인석 칸막이로 유명한 돈코쓰 라멘. 늦게까지 열어 야식으로도 좋아요.' },
  { id: 'fk-kawabata', area: '나카스', kind: 'shop', name: '가와바타 상점가', localName: '上川端商店街', lat: 33.5937, lng: 130.4076, slots: ['morning', 'afternoon'], tags: ['산책', '기념품', '비 오는 날'], stay: 40, memo: '지붕 있는 옛 상점가. 구시다 신사와 캐널시티 사이.' },
  { id: 'fk-mentaiju', area: '나카스', kind: 'food', name: '간소 하카타 멘타이주', localName: '元祖博多めんたい重', lat: 33.5927, lng: 130.4045, slots: ['morning', 'lunch'], tags: ['명란', '맛집'], stay: 50, memo: '명란젓 덮밥 전문점. 아침부터 여는 날이 많아 첫 끼로 좋아요.' },
  { id: 'fk-yoshizuka-unagi', area: '나카스', kind: 'food', name: '요시즈카 우나기야', localName: '吉塚うなぎ屋', lat: 33.5938, lng: 130.406, slots: ['lunch', 'dinner'], tags: ['맛집', '장어'], stay: 60, memo: '나카스 강변의 오래된 장어 덮밥집.' },
  { id: 'fk-donki-nakasu', area: '나카스', kind: 'shop', name: '돈키호테 나카스점', localName: 'ドン・キホーテ 中洲店', lat: 33.593, lng: 130.4058, slots: ['night'], tags: ['쇼핑', '기념품', '늦게까지'], stay: 60, memo: '밤늦게까지 여는 할인점. 과자·화장품 쇼핑.' },

  // ── 텐진 ──
  { id: 'fk-tenjin-chika', area: '텐진', kind: 'shop', name: '텐진 지하상가', localName: '天神地下街', lat: 33.5905, lng: 130.4, slots: ['afternoon', 'night'], tags: ['쇼핑', '비 오는 날'], stay: 90, memo: '유럽풍 지하 쇼핑가. 비 오는 날 걷기 좋아요.' },
  { id: 'fk-kego', area: '텐진', kind: 'sight', name: '게고 신사', localName: '警固神社', lat: 33.5885, lng: 130.3985, slots: ['morning', 'afternoon'], tags: ['산책', '조용한'], stay: 20, memo: '텐진 한가운데 있는 작은 신사. 쇼핑 중 잠깐 쉬어 가기.' },
  { id: 'fk-acros', area: '텐진', kind: 'sight', name: '아크로스 후쿠오카 계단 정원', localName: 'アクロス福岡 ステップガーデン', lat: 33.5913, lng: 130.4025, slots: ['morning', 'afternoon'], tags: ['산책', '사진'], stay: 40, memo: '건물 한쪽 면이 계단식 숲으로 덮인 곳. 개방 시간 확인.' },
  { id: 'fk-tenjin-yatai', area: '텐진', kind: 'food', name: '텐진 포장마차', localName: '天神屋台', lat: 33.5905, lng: 130.4015, slots: ['night'], tags: ['야타이', '맛집'], stay: 90, memo: '나카스보다 덜 붐비는 텐진 쪽 포장마차.' },
  { id: 'fk-shinshin', area: '텐진', kind: 'food', name: '하카타 라멘 신신 텐진본점', localName: '博多らーめん Shin-Shin 天神本店', lat: 33.5885, lng: 130.3953, slots: ['lunch', 'dinner', 'night'], tags: ['라멘', '맛집'], stay: 45, memo: '얇은 면의 부드러운 돈코쓰 라멘. 현지인도 많이 가요.' },
  { id: 'fk-nagahamaya', area: '텐진', kind: 'food', name: '간소 나가하마야', localName: '元祖長浜屋', lat: 33.596, lng: 130.388, slots: ['morning', 'lunch', 'night'], tags: ['라멘', '맛집'], stay: 30, memo: '나가하마 라멘의 원조로 알려진 곳. 메뉴가 라멘 하나.' },

  // ── 다이묘·야쿠인 ──
  { id: 'fk-daimyo', area: '다이묘·야쿠인', kind: 'shop', name: '다이묘 골목 산책', localName: '大名', lat: 33.587, lng: 130.393, slots: ['afternoon'], tags: ['쇼핑', '카페', '산책'], stay: 90, memo: '작은 편집숍·카페가 모인 골목. 천천히 걷기 좋아요.' },
  { id: 'fk-ippudo', area: '다이묘·야쿠인', kind: 'food', name: '잇푸도 다이묘 본점', localName: '一風堂 大名本店', lat: 33.5878, lng: 130.3925, slots: ['lunch', 'dinner'], tags: ['라멘', '맛집'], stay: 45, memo: '잇푸도 1호점. 시로마루·아카마루 비교해 보기.' },
  { id: 'fk-kawaya', area: '다이묘·야쿠인', kind: 'food', name: '도리카와 가와야', localName: 'とりかわ かわ屋', lat: 33.5845, lng: 130.392, slots: ['dinner', 'night'], tags: ['맛집', '이자카야'], stay: 90, memo: '닭껍질 꼬치로 유명한 이자카야. 예약이나 일찍 가기 권장.' },

  // ── 오호리 ──
  { id: 'fk-ohori', area: '오호리', kind: 'sight', name: '오호리 공원', localName: '大濠公園', lat: 33.5862, lng: 130.3765, slots: ['morning', 'afternoon'], tags: ['산책', '자연'], stay: 60, memo: '큰 호수를 한 바퀴 도는 산책길(약 2km).' },
  { id: 'fk-castle', area: '오호리', kind: 'sight', name: '후쿠오카성 터 (마이즈루 공원)', localName: '福岡城跡 舞鶴公園', lat: 33.5847, lng: 130.3829, slots: ['morning', 'afternoon'], tags: ['역사', '산책', '벚꽃'], stay: 60, memo: '성벽과 천수대 터에서 시내 전망. 봄에는 벚꽃 명소.' },
  { id: 'fk-art-museum', area: '오호리', kind: 'sight', name: '후쿠오카시 미술관', localName: '福岡市美術館', lat: 33.5832, lng: 130.3793, slots: ['morning', 'afternoon'], tags: ['미술', '비 오는 날'], stay: 90, memo: '오호리 공원 안 미술관. 쿠사마 야요이 작품도 있어요.' },
  { id: 'fk-japanese-garden', area: '오호리', kind: 'sight', name: '오호리 공원 일본정원', localName: '大濠公園日本庭園', lat: 33.5835, lng: 130.3775, slots: ['morning', 'afternoon'], tags: ['자연', '조용한', '사진'], stay: 40, memo: '연못과 다리가 있는 정갈한 일본식 정원.' },

  // ── 모모치 ──
  { id: 'fk-tower', area: '모모치', kind: 'sight', name: '후쿠오카 타워', localName: '福岡タワー', lat: 33.5933, lng: 130.3515, slots: ['afternoon', 'night'], tags: ['야경', '전망'], stay: 60, memo: '해 질 무렵 올라가 노을과 야경을 같이 보기.' },
  { id: 'fk-momochi', area: '모모치', kind: 'sight', name: '모모치 해변', localName: 'シーサイドももち海浜公園', lat: 33.5951, lng: 130.353, slots: ['afternoon'], tags: ['바다', '산책', '사진'], stay: 45, memo: '타워 바로 앞 인공 해변. 해변가 레스토랑 건물 마리존.' },
  { id: 'fk-city-museum', area: '모모치', kind: 'sight', name: '후쿠오카시 박물관', localName: '福岡市博物館', lat: 33.588, lng: 130.3537, slots: ['morning', 'afternoon'], tags: ['역사', '비 오는 날'], stay: 90, memo: '국보 금인(金印)으로 유명한 박물관.' },
  { id: 'fk-markis', area: '모모치', kind: 'shop', name: '마크이즈 후쿠오카 모모치', localName: 'MARK IS 福岡ももち', lat: 33.593, lng: 130.361, slots: ['afternoon'], tags: ['쇼핑', '비 오는 날'], stay: 90, memo: '돔 옆 쇼핑몰. 타워·해변과 묶기 좋아요.' },

  // ── 다자이후 (근교) ──
  { id: 'fk-dazaifu', area: '다자이후', kind: 'sight', name: '다자이후 텐만구', localName: '太宰府天満宮', lat: 33.5215, lng: 130.5349, slots: ['morning'], tags: ['역사', '근교'], stay: 70, memo: '학문의 신을 모신 신사. 오전에 가면 덜 붐벼요. 니시테쓰로 약 30~40분.' },
  { id: 'fk-umegae', area: '다자이후', kind: 'food', name: '참배길 우메가에모치', localName: '梅ヶ枝餅 参道', lat: 33.5195, lng: 130.533, slots: ['lunch', 'afternoon'], tags: ['간식', '근교'], stay: 30, memo: '참배길 가게마다 파는 구운 찹쌀떡. 갓 구운 걸로.' },
  { id: 'fk-starbucks-dazaifu', area: '다자이후', kind: 'food', name: '스타벅스 다자이후 오모테산도점', localName: 'スターバックス 太宰府天満宮表参道店', lat: 33.52, lng: 130.533, slots: ['afternoon'], tags: ['카페', '건축', '근교'], stay: 30, memo: '나무 막대를 엮은 건축으로 유명한 매장.' },
  { id: 'fk-kyuhaku', area: '다자이후', kind: 'sight', name: '규슈 국립박물관', localName: '九州国立博物館', lat: 33.5181, lng: 130.5383, slots: ['afternoon'], tags: ['역사', '비 오는 날', '근교'], stay: 90, memo: '텐만구 옆 연결 통로로 바로 이동.' },
  { id: 'fk-komyozenji', area: '다자이후', kind: 'sight', name: '고묘젠지', localName: '光明禅寺', lat: 33.5195, lng: 130.5365, slots: ['afternoon'], tags: ['조용한', '자연', '근교'], stay: 30, memo: '돌과 이끼로 만든 정원이 아름다운 작은 절. 단풍철 추천.' },

  // ── 근교 북부 ──
  { id: 'fk-nokonoshima', area: '노코노시마', kind: 'sight', name: '노코노시마 아일랜드 파크', localName: 'のこのしまアイランドパーク', lat: 33.633, lng: 130.3025, slots: ['morning', 'afternoon'], tags: ['자연', '꽃', '근교'], stay: 180, memo: '메이노하마에서 배로 약 10분. 계절 꽃밭과 바다 전망.' },
  { id: 'fk-uminonakamichi', area: '우미노나카미치', kind: 'sight', name: '우미노나카미치 해변공원', localName: '海の中道海浜公園', lat: 33.663, lng: 130.364, slots: ['morning', 'afternoon'], tags: ['자연', '꽃', '근교', '아이와'], stay: 180, memo: '넓은 꽃밭·자전거 길·동물원이 있는 해변 공원.' },
  { id: 'fk-marineworld', area: '우미노나카미치', kind: 'sight', name: '마린 월드 우미노나카미치', localName: 'マリンワールド海の中道', lat: 33.6585, lng: 130.3505, slots: ['afternoon'], tags: ['아이와', '비 오는 날', '근교'], stay: 120, memo: '규슈 바다를 주제로 한 수족관. 돌고래 쇼.' },

  // ── 이토시마 (근교, 차 있으면 편함) ──
  { id: 'fk-futamigaura', area: '이토시마', kind: 'sight', name: '사쿠라이 후타미가우라', localName: '桜井二見ヶ浦', lat: 33.6378, lng: 130.1955, slots: ['afternoon'], tags: ['바다', '사진', '근교', '노을'], stay: 60, memo: '바다 위 흰 도리이와 부부바위. 해 질 녘이 특히 예뻐요. 대중교통은 불편.' },

  // ── 야나가와 (근교) ──
  { id: 'fk-yanagawa', area: '야나가와', kind: 'sight', name: '야나가와 뱃놀이', localName: '柳川川下り', lat: 33.163, lng: 130.406, slots: ['morning', 'afternoon'], tags: ['자연', '근교', '여유'], stay: 90, memo: '수로를 작은 배로 내려가는 뱃놀이. 니시테쓰로 약 50분.' },
  { id: 'fk-yanagawa-unagi', area: '야나가와', kind: 'food', name: '야나가와 장어 찜밥', localName: 'うなぎのせいろ蒸し', lat: 33.157, lng: 130.402, slots: ['lunch'], tags: ['맛집', '장어', '근교'], stay: 60, memo: '야나가와 명물 장어 세이로무시. 뱃놀이 끝나는 곳 근처에 가게가 많아요.' },

  // ── 사사구리 (근교) ──
  { id: 'fk-nanzoin', area: '사사구리', kind: 'sight', name: '난조인 와불', localName: '南蔵院 涅槃像', lat: 33.6235, lng: 130.551, slots: ['morning', 'afternoon'], tags: ['역사', '근교'], stay: 60, memo: '거대한 청동 와불이 있는 절. JR 사사구리선으로 약 25분.' },
]
