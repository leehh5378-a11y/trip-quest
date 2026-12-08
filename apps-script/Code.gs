/**
 * 여행 퀘스트 — 구글 시트 저장소 (JSON API)
 *
 * 이 파일은 구글 시트의 [확장 프로그램 → Apps Script]에 붙여 넣고
 * [배포 → 새 배포 → 웹 앱, 실행: 나, 액세스: 모든 사용자]로 배포한다.
 * 배포 ID를 앱 주소 끝에 #k=<배포 ID> 로 붙이면 연결된다.
 *
 * 시트 구조 (없으면 자동 생성)
 *  - 설정: 항목 | 값
 *  - 날짜: 순서 | 날짜 | 제목
 *  - 일정: ID | 날짜순서 | 시간 | 종류 | 이름 | 현지어 | 메모 | 위도 | 경도 | 주소 | 상세 | 지도링크 | 네이버링크 | 사진 | 사진출처 | 방문
 *          | 체류분 | 소개 | 건너뜀 | 명소ID   ← 2026-12 개편에서 뒤에 추가(예전 시트는 빈 칸으로 읽음)
 *  - 경비: ID | 날짜순서(0=여행 전) | 항목 | 금액 | 통화 | 분류 | 낸 사람 | 나눌 사람 | 메모
 *  - 준비물: ID | 묶음 | 내용 | 완료
 *  - 바우처: ID | 종류 | 이름 | 날짜 | 예약번호 | 메모 | 링크 | 파일 | 시각 | 연결일정
 *  - 도장: 장소ID | 여행ID | 명소ID | 이름 | 종류 | 도안 | 일정시각 | 찍은시각 | 날짜 | 일차ID
 *  - 설정에 '지역ID' 항목 추가
 *
 * 시트에서 직접 고쳐도 onEdit 가 버전을 올려서 앱이 새로 불러온다.
 */

var SHEET_SETTINGS = '설정';
var SHEET_DAYS = '날짜';
var SHEET_PLACES = '일정';
var PLACE_HEADERS = ['ID', '날짜순서', '시간', '종류', '이름', '현지어', '메모', '위도', '경도', '주소', '상세', '지도링크', '네이버링크', '사진', '사진출처', '방문', '체류분', '소개', '건너뜀', '명소ID'];
var KINDS = ['flight', 'train', 'stay', 'food', 'sight', 'shop'];
var SHEET_EXP = '경비';
var SHEET_CHECK = '준비물';
var SHEET_VOUCH = '바우처';
var EXP_HEADERS = ['ID', '날짜순서', '항목', '금액', '통화', '분류', '낸 사람', '나눌 사람', '메모'];
var CHECK_HEADERS = ['ID', '묶음', '내용', '완료'];
var VOUCH_HEADERS = ['ID', '종류', '이름', '날짜', '예약번호', '메모', '링크', '파일', '시각', '연결일정'];
var SHEET_STAMP = '도장';
var STAMP_HEADERS = ['장소ID', '여행ID', '명소ID', '이름', '종류', '도안', '일정시각', '찍은시각', '날짜', '일차ID'];
var MAX_STAMPS = 1000;
var EXP_CATS = ['food', 'move', 'stay', 'shop', 'ticket', 'etc'];
var VOUCH_KINDS = ['flight', 'stay', 'rail', 'ticket', 'etc'];
var MAX_EXP = 1000;
var MAX_CHECK = 300;
var MAX_VOUCH = 100;
var PHOTO_FOLDER = '여행 퀘스트 사진';
var MAX_PHOTO_BYTES = 3 * 1024 * 1024;
var MAX_PHOTOS = 400;
var MAX_DAYS = 60;
var MAX_PLACES = 500;

// ───────── 입구 ─────────
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.action === 'version') return json_({ version: getVersion_() });
    if (p.action === 'photo') return json_({ data: readPhoto_(p.ref) });
    if (p.action === 'apis') return json_(apis_());
    if (p.action === 'popular') return json_(popular_(p.region, p.cat, p.page));
    if (p.action === 'check') return json_({ place: check_(p.q) });
    if (p.action === 'search') return json_({ items: search_(p.q) });
    if (p.action === 'dayinfo') return json_(dayInfo_(p.pts, p.mode));
    return json_({ trip: readTrip_(), version: getVersion_() });
  } catch (err) {
    return json_({ error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'save') return json_(saveTrip_(body.trip, Number(body.baseVersion)));
    if (body.action === 'upload') return json_({ ref: savePhoto_(body.dataUrl) });
    throw new Error('알 수 없는 요청이에요.');
  } catch (err) {
    return json_({ error: String(err.message || err) });
  }
}

/** 시트를 손으로 고치면 버전을 올린다 (단순 트리거). */
function onEdit() {
  bumpVersion_();
}

/** 처음 한 번 편집기에서 실행해 권한을 승인하고 시트를 만든다. */
function setup() {
  ensureSheets_();
  photoFolder_();
  Logger.log('준비 완료. 버전 ' + getVersion_());
}

/** 새 탭(경비·준비물·바우처)을 만들고, 읽기→쓰기 왕복이 내용을 바꾸지 않는지 확인한다. */
function upgradeSheets() {
  ensureSheets_();
  var before = readTrip_();
  if (!before) { Logger.log('아직 저장된 일정이 없어요. 탭만 만들었어요.'); return; }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    writeTrip_(clean_(before));
  } finally {
    lock.releaseLock();
  }
  var after = readTrip_();
  Logger.log(JSON.stringify(before) === JSON.stringify(after) ? '왕복 확인: 내용 그대로' : '왕복 차이 있음! 전: ' + JSON.stringify(before).slice(0, 800) + ' / 후: ' + JSON.stringify(after).slice(0, 800));
}

// ───────── 버전 ─────────
function getVersion_() {
  return Number(PropertiesService.getScriptProperties().getProperty('VERSION') || 1);
}
function bumpVersion_() {
  var v = getVersion_() + 1;
  PropertiesService.getScriptProperties().setProperty('VERSION', String(v));
  return v;
}

// ───────── 읽기 ─────────
function readTrip_() {
  var ss = SpreadsheetApp.getActive();
  var set = ss.getSheetByName(SHEET_SETTINGS);
  var daySheet = ss.getSheetByName(SHEET_DAYS);
  var placeSheet = ss.getSheetByName(SHEET_PLACES);
  if (!set || !daySheet || !placeSheet) return null;

  var s = {};
  var sv = set.getDataRange().getValues();
  for (var i = 1; i < sv.length; i++) if (sv[i][0]) s[String(sv[i][0])] = sv[i][1];
  if (!s['제목'] && daySheet.getLastRow() < 2) return null;

  var days = [];
  var dv = daySheet.getDataRange().getValues();
  for (var d = 1; d < dv.length; d++) {
    if (dv[d][0] === '' && dv[d][1] === '') continue;
    days.push({ order: Number(dv[d][0]) || d, date: dateStr_(dv[d][1]), title: String(dv[d][2] || ''), places: [] });
  }
  days.sort(function (a, b) { return a.order - b.order; });
  var byOrder = {};
  days.forEach(function (x) { byOrder[x.order] = x; });

  var pv = placeSheet.getDataRange().getValues();
  for (var r = 1; r < pv.length; r++) {
    var row = pv[r];
    if (!row[4]) continue;
    var day = byOrder[Number(row[1])];
    if (!day) continue;
    var details = [];
    try { details = row[10] ? JSON.parse(row[10]) : []; } catch (e) { details = []; }
    var place = {
      id: String(row[0] || ('s' + r)),
      time: timeStr_(row[2]),
      kind: KINDS.indexOf(String(row[3])) >= 0 ? String(row[3]) : 'sight',
      name: String(row[4]),
      localName: String(row[5] || ''),
      memo: String(row[6] || ''),
      lat: row[7] === '' ? null : Number(row[7]),
      lng: row[8] === '' ? null : Number(row[8]),
      address: String(row[9] || ''),
      details: details,
      mapUrl: String(row[11] || ''),
      naverUrl: String(row[12] || ''),
      photo: String(row[13] || ''),
      photoCredit: String(row[14] || ''),
      done: row[15] === true || String(row[15]).toUpperCase() === 'TRUE',
    };
    // 개편 칸(예전 시트에는 없음 → 넣지 않음)
    var stay = Number(row[16]);
    if (stay > 0) place.stayMin = stay;
    if (row[17]) place.note = String(row[17]);
    if (bool_(row[18])) place.skipped = true;
    if (row[19]) place.venueId = String(row[19]);
    day.places.push(place);
  }

  var rows_ = function (name) {
    var sh = ss.getSheetByName(name);
    return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues() : [];
  };
  var expenses = rows_(SHEET_EXP).filter(function (r) { return r[0] && r[2] !== ''; }).map(function (r) {
    return {
      id: String(r[0]), day: Number(r[1]) - 1, title: String(r[2]), amount: Number(r[3]) || 0,
      cur: r[4] === 'KRW' ? 'KRW' : 'JPY', cat: EXP_CATS.indexOf(String(r[5])) >= 0 ? String(r[5]) : 'etc',
      payer: String(r[6] || ''), split: String(r[7] || '').split(',').map(function (x) { return x.trim(); }).filter(String),
      memo: String(r[8] || ''),
    };
  });
  var checklist = rows_(SHEET_CHECK).filter(function (r) { return r[0] && r[2] !== ''; }).map(function (r) {
    return { id: String(r[0]), group: String(r[1] || ''), text: String(r[2]), done: bool_(r[3]) };
  });
  var vouchers = rows_(SHEET_VOUCH).filter(function (r) { return r[0] && r[2] !== ''; }).map(function (r) {
    var v = {
      id: String(r[0]), kind: VOUCH_KINDS.indexOf(String(r[1])) >= 0 ? String(r[1]) : 'etc', title: String(r[2]),
      date: dateStr_(r[3]), code: String(r[4] || ''), memo: String(r[5] || ''), link: String(r[6] || ''), file: String(r[7] || ''),
    };
    var vt = timeStr_(r[8]);
    if (vt) v.time = vt;
    if (r[9]) v.placeId = String(r[9]);
    return v;
  });
  var stamps = rows_(SHEET_STAMP).filter(function (r) { return r[0] && r[7]; }).map(function (r) {
    var st = {
      placeId: String(r[0]), tripId: String(r[1] || ''), name: String(r[3] || ''),
      kind: KINDS.indexOf(String(r[4])) >= 0 ? String(r[4]) : 'sight', at: String(r[7]), date: dateStr_(r[8]),
    };
    if (r[2]) st.venueId = String(r[2]);
    if (r[5]) st.design = String(r[5]);
    if (timeStr_(r[6])) st.time = timeStr_(r[6]);
    if (r[9]) st.dayId = String(r[9]);
    return st;
  });

  var out = {
    expenses: expenses,
    checklist: checklist,
    vouchers: vouchers,
    rate: Number(s['환율']) || 0,
    budget: Number(s['예산']) || 0,
    title: String(s['제목'] || ''),
    tagline: String(s['한줄소개'] || ''),
    travelers: String(s['여행자'] || ''),
    region: String(s['지역'] || ''),
    isSample: bool_(s['샘플']),
    routeIsExample: bool_(s['예시경로']),
    cover: { image: String(s['표지사진'] || ''), credit: String(s['표지출처'] || '') },
    days: days.map(function (x) { return { date: x.date, title: x.title, places: x.places }; }),
  };
  if (s['지역ID']) out.regionId = String(s['지역ID']);
  if (stamps.length) out.stamps = stamps;
  return out;
}

// ───────── 저장 ─────────
function saveTrip_(trip, baseVersion) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('다른 사람이 저장 중이에요. 잠시 뒤 다시 시도해 주세요.');
  try {
    var current = getVersion_();
    if (baseVersion !== current) {
      // 그 사이 다른 사람이 고침 → 최신 내용을 돌려주고 앱이 합치게 한다
      return { ok: false, version: current, trip: readTrip_() };
    }
    var t = clean_(trip);
    writeTrip_(t);
    var v = bumpVersion_();
    try { trashUnusedPhotos_(t); } catch (e) { /* 정리 실패는 저장에 영향 없음 */ }
    return { ok: true, version: v };
  } finally {
    lock.releaseLock();
  }
}

function writeTrip_(t) {
  ensureSheets_();
  var ss = SpreadsheetApp.getActive();

  var set = ss.getSheetByName(SHEET_SETTINGS);
  var rows = [
    ['항목', '값'],
    ['제목', t.title], ['한줄소개', t.tagline], ['여행자', t.travelers], ['지역', t.region],
    ['샘플', t.isSample], ['예시경로', t.routeIsExample],
    ['표지사진', t.cover.image], ['표지출처', t.cover.credit],
    ['환율', t.rate], ['예산', t.budget], ['지역ID', t.regionId],
  ];
  set.clearContents();
  set.getRange(1, 1, rows.length, 2).setValues(rows);

  var daySheet = ss.getSheetByName(SHEET_DAYS);
  daySheet.clearContents();
  var dRows = [['순서', '날짜', '제목']];
  t.days.forEach(function (d, i) { dRows.push([i + 1, d.date, d.title]); });
  daySheet.getRange(1, 2, dRows.length, 1).setNumberFormat('@'); // 날짜를 글자로 (시간대 밀림 방지)
  daySheet.getRange(1, 1, dRows.length, 3).setValues(dRows);

  var placeSheet = ss.getSheetByName(SHEET_PLACES);
  placeSheet.clearContents();
  var pRows = [PLACE_HEADERS];
  t.days.forEach(function (d, i) {
    d.places.forEach(function (p) {
      pRows.push([
        p.id, i + 1, p.time, p.kind, p.name, p.localName, p.memo,
        p.lat == null ? '' : p.lat, p.lng == null ? '' : p.lng, p.address,
        p.details.length ? JSON.stringify(p.details) : '', p.mapUrl, p.naverUrl,
        p.photo, p.photoCredit, p.done,
        p.stayMin || '', p.note, p.skipped, p.venueId,
      ]);
    });
  });
  placeSheet.getRange(1, 3, pRows.length, 1).setNumberFormat('@'); // 시간이 날짜로 바뀌지 않게
  placeSheet.getRange(1, 1, pRows.length, PLACE_HEADERS.length).setValues(pRows);

  writeRows_(ss, SHEET_EXP, EXP_HEADERS, t.expenses.map(function (x) {
    return [x.id, x.day + 1, x.title, x.amount, x.cur, x.cat, x.payer, x.split.join(', '), x.memo];
  }), [3]);
  writeRows_(ss, SHEET_CHECK, CHECK_HEADERS, t.checklist.map(function (x) {
    return [x.id, x.group, x.text, x.done];
  }), []);
  writeRows_(ss, SHEET_VOUCH, VOUCH_HEADERS, t.vouchers.map(function (x) {
    return [x.id, x.kind, x.title, x.date, x.code, x.memo, x.link, x.file, x.time, x.placeId];
  }), [4, 5, 9]);
  writeRows_(ss, SHEET_STAMP, STAMP_HEADERS, t.stamps.map(function (x) {
    return [x.placeId, x.tripId, x.venueId, x.name, x.kind, x.design, x.time, x.at, x.date, x.dayId];
  }), [7, 8, 9]);
}

/** 머리줄 + 내용. textCols(1부터)는 글자로 저장(날짜·예약번호가 숫자/날짜로 바뀌지 않게). */
function writeRows_(ss, name, headers, rows, textCols) {
  var sh = ss.getSheetByName(name);
  sh.clearContents();
  var all = [headers].concat(rows);
  textCols.forEach(function (c) { sh.getRange(1, c, all.length, 1).setNumberFormat('@'); });
  sh.getRange(1, 1, all.length, headers.length).setValues(all);
}

function ensureSheets_() {
  var ss = SpreadsheetApp.getActive();
  [[SHEET_SETTINGS, ['항목', '값']], [SHEET_DAYS, ['순서', '날짜', '제목']], [SHEET_PLACES, PLACE_HEADERS],
   [SHEET_EXP, EXP_HEADERS], [SHEET_CHECK, CHECK_HEADERS], [SHEET_VOUCH, VOUCH_HEADERS], [SHEET_STAMP, STAMP_HEADERS]].forEach(function (x) {
    var sh = ss.getSheetByName(x[0]);
    if (!sh) {
      sh = ss.insertSheet(x[0]);
      sh.getRange(1, 1, 1, x[1].length).setValues([x[1]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
}

// ───────── 입력 정리 (링크를 아는 누구나 저장할 수 있으므로 꼭 검사) ─────────
function clean_(trip) {
  if (!trip || typeof trip !== 'object') throw new Error('일정 데이터가 비어 있어요.');
  var days = Array.isArray(trip.days) ? trip.days.slice(0, MAX_DAYS) : [];
  var count = 0;
  var idOf = function (v) { return /^[A-Za-z0-9_-]{1,40}$/.test(String(v)) ? String(v) : 'x' + Utilities.getUuid().slice(0, 8); };
  var list = function (v, max) { return Array.isArray(v) ? v.slice(0, max).filter(function (x) { return x && typeof x === 'object'; }) : []; };
  return {
    expenses: list(trip.expenses, MAX_EXP).map(function (x) {
      return {
        id: idOf(x.id), day: Math.max(-1, Math.min(MAX_DAYS, Math.floor(Number(x.day)) || 0)),
        title: str_(x.title, 80) || '지출', amount: num_(x.amount, 0, 1e10) || 0,
        cur: x.cur === 'KRW' ? 'KRW' : 'JPY', cat: EXP_CATS.indexOf(x.cat) >= 0 ? x.cat : 'etc',
        payer: str_(x.payer, 20).replace(/,/g, ' '),
        split: (Array.isArray(x.split) ? x.split : []).slice(0, 20).map(function (n) { return str_(n, 20).replace(/,/g, ' '); }).filter(String),
        memo: str_(x.memo, 300),
      };
    }),
    checklist: list(trip.checklist, MAX_CHECK).map(function (x) {
      return { id: idOf(x.id), group: str_(x.group, 30), text: str_(x.text, 100) || '할 일', done: !!x.done };
    }),
    vouchers: list(trip.vouchers, MAX_VOUCH).map(function (x) {
      return {
        id: idOf(x.id), kind: VOUCH_KINDS.indexOf(x.kind) >= 0 ? x.kind : 'etc', title: str_(x.title, 80) || '예약',
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) ? String(x.date) : '', code: str_(x.code, 60),
        memo: str_(x.memo, 500), link: url_(x.link), file: ref_(x.file),
        time: hhmm_(x.time), placeId: optId_(x.placeId),
      };
    }),
    stamps: list(trip.stamps, MAX_STAMPS).filter(function (x) { return optId_(x.placeId) && /^\d{4}-\d{2}-\d{2}T/.test(String(x.at)); }).map(function (x) {
      return {
        placeId: optId_(x.placeId), tripId: str_(x.tripId, 80), venueId: str_(x.venueId, 120), name: str_(x.name, 80),
        kind: KINDS.indexOf(x.kind) >= 0 ? x.kind : 'sight', design: str_(x.design, 20), time: hhmm_(x.time),
        at: str_(x.at, 40), date: /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) ? String(x.date) : '', dayId: optId_(x.dayId),
      };
    }),
    regionId: /^[a-z0-9_-]{1,40}$/.test(String(trip.regionId || '')) ? String(trip.regionId) : '',
    rate: num_(trip.rate, 0, 100000) || 0,
    budget: num_(trip.budget, 0, 1e11) || 0,
    title: str_(trip.title, 80),
    tagline: str_(trip.tagline, 160),
    travelers: str_(trip.travelers, 40),
    region: str_(trip.region, 40),
    isSample: !!trip.isSample,
    routeIsExample: !!trip.routeIsExample,
    cover: { image: ref_(trip.cover && trip.cover.image), credit: str_(trip.cover && trip.cover.credit, 120) },
    days: days.map(function (d) {
      var places = Array.isArray(d && d.places) ? d.places : [];
      return {
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(d.date)) ? String(d.date) : '',
        title: str_(d.title, 60),
        places: places.filter(function () { return ++count <= MAX_PLACES; }).map(function (p) {
          return {
            id: /^[A-Za-z0-9_-]{1,40}$/.test(String(p.id)) ? String(p.id) : 'p' + Utilities.getUuid().slice(0, 8),
            time: /^\d{1,2}:\d{2}$/.test(String(p.time || '')) ? String(p.time) : '',
            kind: KINDS.indexOf(p.kind) >= 0 ? p.kind : 'sight',
            name: str_(p.name, 80) || '이름 없는 장소',
            localName: str_(p.localName, 80),
            memo: str_(p.memo, 1000),
            lat: num_(p.lat, -90, 90),
            lng: num_(p.lng, -180, 180),
            address: str_(p.address, 200),
            details: (Array.isArray(p.details) ? p.details : []).slice(0, 20).map(function (x) {
              return { label: str_(x && x.label, 40), value: str_(x && x.value, 300) };
            }),
            mapUrl: url_(p.mapUrl),
            naverUrl: url_(p.naverUrl),
            photo: ref_(p.photo),
            photoCredit: str_(p.photoCredit, 120),
            done: !!p.done,
            stayMin: Math.round(num_(p.stayMin, 0, 24 * 60) || 0),
            note: str_(p.note, 300),
            skipped: !!p.skipped,
            venueId: str_(p.venueId, 120),
          };
        }),
      };
    }),
  };
}

/** 비어 있어도 되는 ID. 형식이 맞지 않으면 '' */
function optId_(v) {
  return /^[A-Za-z0-9_:-]{1,60}$/.test(String(v || '')) ? String(v) : '';
}

function str_(v, max) {
  var s = v == null ? '' : String(v);
  // 시트 수식으로 해석되지 않게 막는다 (앞에 ' 를 붙이면 시트는 글자로만 저장)
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s.slice(0, max);
}
function num_(v, lo, hi) {
  var n = Number(v);
  return v === null || v === '' || v === undefined || !isFinite(n) || n < lo || n > hi ? null : n;
}
function url_(v) {
  var s = String(v || '').trim();
  return /^https:\/\/[^\s"'<>]{1,1500}$/.test(s) ? s : '';
}
function ref_(v) {
  var s = String(v || '');
  return /^drive:[A-Za-z0-9_-]{10,100}$/.test(s) ? s : '';
}
function bool_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}
function dateStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v || '');
}
/** 입력용 시각 검사(HH:MM). 아니면 '' */
function hhmm_(v) {
  return /^\d{1,2}:\d{2}$/.test(String(v || '')) ? String(v) : '';
}
function timeStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'HH:mm');
  return String(v || '');
}

// ───────── 사진 ─────────
function photoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PHOTO_FOLDER');
  if (id) {
    try {
      var f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (e) { /* 지워졌으면 새로 만든다 */ }
  }
  var folder = DriveApp.createFolder(PHOTO_FOLDER);
  props.setProperty('PHOTO_FOLDER', folder.getId());
  return folder;
}

function savePhoto_(dataUrl) {
  var m = /^data:(?:image|application)\/(jpeg|png|webp|pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('파일 형식이 맞지 않아요 (JPEG·PNG·WEBP·PDF).');
  if (m[1] === 'pdf' && String(dataUrl).indexOf('data:application/pdf') !== 0) throw new Error('파일 형식이 맞지 않아요.');
  if (m[1] !== 'pdf' && String(dataUrl).indexOf('data:image/') !== 0) throw new Error('파일 형식이 맞지 않아요.');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('사진이 너무 커요 (3MB 이하).');
  var folder = photoFolder_();
  var n = 0;
  var it = folder.getFiles();
  while (it.hasNext()) { it.next(); if (++n >= MAX_PHOTOS) throw new Error('사진이 너무 많아요. 안 쓰는 사진을 지워 주세요.'); }
  if (m[1] === 'pdf' && Utilities.newBlob(bytes.slice(0, 5)).getDataAsString() !== '%PDF-') throw new Error('PDF 파일이 아니에요.');
  var type = m[1] === 'pdf' ? 'application/pdf' : 'image/' + m[1];
  var blob = Utilities.newBlob(bytes, type, (m[1] === 'pdf' ? 'file-' : 'photo-') + Date.now() + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]));
  return 'drive:' + folder.createFile(blob).getId();
}

/** 사진 폴더 안의 파일만 돌려준다 (다른 드라이브 파일은 절대 읽지 않음). */
function readPhoto_(ref) {
  var r = ref_(ref);
  if (!r) throw new Error('사진 주소가 맞지 않아요.');
  var file = DriveApp.getFileById(r.slice(6));
  var folderId = photoFolder_().getId();
  var parents = file.getParents();
  var inside = false;
  while (parents.hasNext()) if (parents.next().getId() === folderId) inside = true;
  if (!inside || file.isTrashed()) throw new Error('사진을 찾을 수 없어요.');
  var blob = file.getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

/** 일정에서 빠진 사진은 1시간 뒤 휴지통으로 (방금 올린 사진은 남김). */
function trashUnusedPhotos_(t) {
  var used = {};
  if (t.cover.image) used[t.cover.image.slice(6)] = true;
  t.days.forEach(function (d) { d.places.forEach(function (p) { if (p.photo) used[p.photo.slice(6)] = true; }); });
  t.vouchers.forEach(function (v) { if (v.file) used[v.file.slice(6)] = true; });
  var cutoff = Date.now() - 60 * 60 * 1000;
  var it = photoFolder_().getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (!used[f.getId()] && f.getDateCreated().getTime() < cutoff) f.setTrashed(true);
  }
}

// ───────── 바깥 정보: 구글 장소(Places API New) · 네이버 블로그 검색(NAVER API HUB) ─────────
// 키는 코드에 넣지 않는다. [프로젝트 설정 → 스크립트 속성]에 직접 넣는다.
//   GOOGLE_PLACES_KEY            구글 Places API (New) 키 (서버 전용, 앱에 안 보냄)
//   MAPS_BROWSER_KEY             구글 지도 JavaScript API 키 (웹사이트 주소 제한 걸고, 앱에 보냄)
//   NAVER_HUB_ID, NAVER_HUB_SECRET  NAVER API HUB 검색 API 키 (있으면 이쪽을 먼저 씀)
//   NAVER_CLIENT_ID, NAVER_CLIENT_SECRET  예전 developers.naver.com 검색 API 키 (HUB 키가 없을 때)
//   GOOGLE_DAILY_LIMIT (선택, 기본 150)  NAVER_DAILY_LIMIT (선택, 기본 3000)
//   ROUTES_DAILY_LIMIT (선택, 기본 300)  이동 시간(Routes API). 같은 GOOGLE_PLACES_KEY 를 쓰므로 그 키에서 Routes API 를 켜야 한다.
// 링크를 아는 누구나 부를 수 있으므로 하루 한도를 넘으면 멈춘다 (요금 폭탄 방지).
var PLACE_FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location',
  'places.rating', 'places.userRatingCount', 'places.primaryType', 'places.primaryTypeDisplayName',
  'places.types', 'places.businessStatus', 'places.googleMapsUri',
  'places.currentOpeningHours.openNow', 'places.regularOpeningHours.weekdayDescriptions',
  'places.editorialSummary', 'places.addressComponents',
].join(',');
var EXT_CACHE_SEC = 6 * 60 * 60; // 6시간만 잠깐 보관

/** 처음 한 번 편집기에서 실행: 바깥 연결 권한 승인 + 키가 맞는지 확인. */
function setupApis() {
  var s = apis_();
  Logger.log('구글 키: ' + (s.google ? '있음' : '없음') + ' / 네이버 키: ' + (s.naver ? '있음' : '없음'));
  if (s.google) Logger.log('구글 확인: ' + JSON.stringify(placesSearch_('후쿠오카 캐널시티', 1)[0] || '결과 없음').slice(0, 200));
  if (s.naver) Logger.log('네이버 확인: 블로그 ' + JSON.stringify(blogCounts_(['캐널시티'], '후쿠오카')));
}

function apis_() {
  var p = PropertiesService.getScriptProperties();
  // 지도 키는 브라우저용(웹사이트 주소 제한 필수)이라 앱에 내려 보낸다. 장소 키는 절대 내려 보내지 않는다.
  var mapsKey = p.getProperty('MAPS_BROWSER_KEY') || '';
  return { google: !!p.getProperty('GOOGLE_PLACES_KEY'), naver: !!naverApi_(), mapsKey: /^[A-Za-z0-9_-]{20,60}$/.test(mapsKey) ? mapsKey : '' };
}

/** 네이버 검색: API HUB 키가 있으면 그쪽, 없으면 예전 developers.naver.com 키. 둘 다 없으면 null. */
function naverApi_() {
  var p = PropertiesService.getScriptProperties();
  var hubId = p.getProperty('NAVER_HUB_ID');
  var hubSecret = p.getProperty('NAVER_HUB_SECRET');
  if (hubId && hubSecret) {
    return { url: 'https://naverapihub.apigw.ntruss.com/search/v1/blog', headers: { 'X-NCP-APIGW-API-KEY-ID': hubId, 'X-NCP-APIGW-API-KEY': hubSecret } };
  }
  var id = p.getProperty('NAVER_CLIENT_ID');
  var secret = p.getProperty('NAVER_CLIENT_SECRET');
  if (id && secret) {
    return { url: 'https://openapi.naver.com/v1/search/blog.json', headers: { 'X-Naver-Client-Id': id, 'X-Naver-Client-Secret': secret } };
  }
  return null;
}

// 인기 장소: 분류(또는 세부 분류 검색어)별 20곳씩, '더 보기'로 최대 3쪽(60곳).
// 다음 쪽은 앞 쪽 결과에 들어 있는 구글 nextPageToken 으로 이어 받는다(토큰은 앱에 보내지 않음).
var POP_PAGES = 3;
function popular_(region, cat, page) {
  region = word_(region, 20);
  cat = word_(cat, 30);
  page = Math.max(1, Math.min(POP_PAGES, parseInt(page, 10) || 1));
  if (!region) throw new Error('지역을 적어 주세요.');
  var r = popPage_(region, cat, page);
  return { items: r.items, naver: r.naver, more: !!r.tok && page < POP_PAGES };
}

function popKey_(region, cat, page) { return 'pop3|' + region + '|' + cat + '|' + page; }

function popPage_(region, cat, page) {
  return cached_(popKey_(region, cat, page), function () {
    var tok = '';
    if (page > 1) {
      tok = popPage_(region, cat, page - 1).tok;
      if (!tok) return { items: [], naver: false, tok: '' };
    }
    var res;
    try {
      res = placesSearchPage_(region + ' ' + (cat || '가볼 만한 곳'), 20, tok);
    } catch (e) {
      if (!tok) throw e;
      // 오래된 토큰일 수 있음: 앞 쪽들을 지워 다음 시도 때 처음부터 새로 받게 한다.
      var cache = CacheService.getScriptCache();
      for (var i = 1; i < page; i++) if (cache.remove) cache.remove(hash_(popKey_(region, cat, i)));
      throw new Error('목록이 오래되어 새로 받아야 해요. 한 번 더 눌러 주세요.');
    }
    var places = res.places.filter(function (x) {
      return x.lat != null && x.lat > 24 && x.lat < 46 && x.lng > 122 && x.lng < 154; // 일본 안쪽만
    });
    var api = apis_();
    var counts = api.naver && places.length ? blogCounts_(places.map(function (x) { return x.name; }), region) : null;
    places.forEach(function (x, i) {
      x.blog = counts && counts[i] ? counts[i].n : null;
      x.blogSnippet = counts && counts[i] ? counts[i].s : '';
    });
    return { items: places, naver: !!counts, tok: res.next };
  });
}

function check_(q) {
  q = word_(q, 60);
  if (!q) throw new Error('장소 이름이 비어 있어요.');
  return cached_('chk2|' + q, function () { return placesSearch_(q, 1)[0] || null; });
}

/** 사용자가 이름으로 찾는 곳(최대 10곳, 일본 안쪽만) */
function search_(q) {
  q = word_(q, 60);
  if (!q) throw new Error('찾을 이름을 적어 주세요.');
  return cached_('srch1|' + q, function () {
    return placesSearch_(q, 10).filter(function (x) {
      return x.lat == null || (x.lat > 24 && x.lat < 46 && x.lng > 122 && x.lng < 154);
    });
  });
}

// ───────── 하루 정보: 실제 이동 시간(Routes API) + 영업시간(Places API) ─────────
// pts: [{ n: 이름, lat, lng, g: 구글 장소 ID(있으면) }] 최대 15곳, mode: 'car' | 'transit'
// 한 구간·한 장소씩 6시간 캐시. 이동 시간 한도는 ROUTES_DAILY_LIMIT(기본 300).
var MAX_DAY_PTS = 15;
function dayInfo_(ptsJson, mode) {
  var pts;
  try { pts = JSON.parse(String(ptsJson || '[]')); } catch (e) { throw new Error('장소 목록이 이상해요.'); }
  if (!Array.isArray(pts)) throw new Error('장소 목록이 이상해요.');
  pts = pts.slice(0, MAX_DAY_PTS).map(function (x) {
    var lat = Number(x && x.lat), lng = Number(x && x.lng);
    var ok = isFinite(lat) && isFinite(lng) && lat > 24 && lat < 46 && lng > 122 && lng < 154;
    return { n: word_(x && x.n, 60), lat: ok ? lat : null, lng: ok ? lng : null, g: /^[A-Za-z0-9_-]{10,300}$/.test(String(x && x.g || '')) ? String(x.g) : '' };
  });
  mode = mode === 'car' ? 'car' : 'transit';
  var legs = [], places = [], errors = {};
  for (var i = 0; i < pts.length; i++) {
    try { places.push(hoursOf_(pts[i])); } catch (e) { places.push(null); errors.hours = String(e.message || e); }
    if (i === 0) continue;
    try { legs.push(legOf_(pts[i - 1], pts[i], mode)); } catch (e) { legs.push(null); errors.route = String(e.message || e); }
  }
  return { legs: legs, places: places, errors: errors };
}

function placesKey_() {
  var key = PropertiesService.getScriptProperties().getProperty('GOOGLE_PLACES_KEY');
  if (!key) throw new Error('구글 장소 키가 아직 연결되지 않았어요.');
  return key;
}

function hoursOf_(p) {
  if (!p.g && (!p.n || p.lat == null)) return null;
  return cached_('hrs1|' + (p.g || p.n + '|' + p.lat.toFixed(4) + ',' + p.lng.toFixed(4)), function () {
    var key = placesKey_();
    var fields = 'id,displayName,businessStatus,regularOpeningHours.periods,regularOpeningHours.weekdayDescriptions';
    var res, x;
    quota_('G', 1, 'GOOGLE_DAILY_LIMIT', 150);
    if (p.g) {
      res = UrlFetchApp.fetch('https://places.googleapis.com/v1/places/' + encodeURIComponent(p.g) + '?languageCode=ko', {
        headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields },
        muteHttpExceptions: true,
      });
      if (res.getResponseCode() !== 200) return null;
      x = JSON.parse(res.getContentText());
    } else {
      res = UrlFetchApp.fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'post',
        contentType: 'application/json',
        headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields.split(',').map(function (f) { return 'places.' + f; }).join(',') + ',places.location' },
        payload: JSON.stringify({ textQuery: p.n, languageCode: 'ko', regionCode: 'JP', pageSize: 1, locationBias: { circle: { center: { latitude: p.lat, longitude: p.lng }, radius: 500 } } }),
        muteHttpExceptions: true,
      });
      if (res.getResponseCode() !== 200) return null;
      x = (JSON.parse(res.getContentText()).places || [])[0];
      // 이름만 비슷한 먼 곳은 버린다(1km 넘게 떨어지면 다른 곳)
      if (!x || !x.location || kmApart_(p.lat, p.lng, x.location.latitude, x.location.longitude) > 1) return null;
    }
    var h = x.regularOpeningHours || {};
    return {
      id: x.id || '',
      status: x.businessStatus || '',
      hours: h.weekdayDescriptions || [],
      periods: (h.periods || []).map(function (q) {
        return { o: q.open ? [q.open.day, q.open.hour || 0, q.open.minute || 0] : null, c: q.close ? [q.close.day, q.close.hour || 0, q.close.minute || 0] : null };
      }),
    };
  });
}

function kmApart_(a, b, c, d) {
  var dx = (b - d) * 111 * Math.cos(((a + c) / 2) * Math.PI / 180), dy = (a - c) * 111;
  return Math.sqrt(dx * dx + dy * dy);
}

function legOf_(a, b, mode) {
  if (a.lat == null || b.lat == null) return null;
  var straight = kmApart_(a.lat, a.lng, b.lat, b.lng);
  var travel = straight < 1 ? 'WALK' : mode === 'car' ? 'DRIVE' : 'TRANSIT';
  var k = 'rt1|' + travel + '|' + a.lat.toFixed(5) + ',' + a.lng.toFixed(5) + '|' + b.lat.toFixed(5) + ',' + b.lng.toFixed(5);
  return cached_(k, function () {
    var r = route_(a, b, travel);
    // 대중교통 경로를 못 받으면(일본은 구글 대중교통 경로가 안 나오는 곳이 많다) 차 기준으로라도 알려 준다
    if (!r && travel === 'TRANSIT') {
      r = route_(a, b, 'DRIVE');
      if (r) r.alt = 'drive';
    }
    return r;
  });
}

function route_(a, b, travel) {
  quota_('R', 1, 'ROUTES_DAILY_LIMIT', 300);
  var body = {
    origin: { location: { latLng: { latitude: a.lat, longitude: a.lng } } },
    destination: { location: { latLng: { latitude: b.lat, longitude: b.lng } } },
    travelMode: travel,
    languageCode: 'ko',
    regionCode: 'JP',
  };
  if (travel === 'DRIVE') body.routingPreference = 'TRAFFIC_UNAWARE';
  var res = UrlFetchApp.fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-Goog-Api-Key': placesKey_(), 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline' },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  if (code === 403) throw new Error('구글 키에 Routes API가 켜져 있지 않아요.');
  if (code !== 200) {
    Logger.log(res.getContentText().slice(0, 500));
    throw new Error('이동 시간 조회 실패 (' + code + ')');
  }
  var r = (JSON.parse(res.getContentText()).routes || [])[0];
  if (!r || !r.duration) return null;
  return {
    min: Math.max(1, Math.round(parseInt(r.duration, 10) / 60)),
    km: Math.round((r.distanceMeters || 0) / 100) / 10,
    mode: travel === 'WALK' ? 'walk' : travel === 'DRIVE' ? 'drive' : 'transit',
    line: (r.polyline && r.polyline.encodedPolyline) || '',
  };
}

function placesSearch_(query, size) {
  return placesSearchPage_(query, size, '').places;
}

/** Text Search 한 쪽. pageToken 이 있으면 그 다음 쪽, next 는 그다음 쪽 토큰(없으면 ''). */
function placesSearchPage_(query, size, pageToken) {
  var key = PropertiesService.getScriptProperties().getProperty('GOOGLE_PLACES_KEY');
  if (!key) throw new Error('구글 장소 키가 아직 연결되지 않았어요.');
  quota_('G', 1, 'GOOGLE_DAILY_LIMIT', 150);
  var res = UrlFetchApp.fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': PLACE_FIELDS + ',nextPageToken' },
    payload: JSON.stringify(pageToken
      ? { textQuery: query, languageCode: 'ko', regionCode: 'JP', pageSize: size, pageToken: pageToken }
      : { textQuery: query, languageCode: 'ko', regionCode: 'JP', pageSize: size }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    Logger.log(res.getContentText().slice(0, 500));
    throw new Error('구글 장소 조회 실패 (' + res.getResponseCode() + ')');
  }
  var body = JSON.parse(res.getContentText());
  var places = (body.places || []).map(function (p) {
    return {
      id: p.id,
      name: (p.displayName && p.displayName.text) || '',
      address: p.formattedAddress || '',
      lat: p.location ? p.location.latitude : null,
      lng: p.location ? p.location.longitude : null,
      rating: p.rating || null,
      reviews: p.userRatingCount || 0,
      type: p.primaryType || '',
      typeKo: (p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || '',
      types: p.types || [],
      status: p.businessStatus || '',
      openNow: p.currentOpeningHours ? !!p.currentOpeningHours.openNow : null,
      hours: (p.regularOpeningHours && p.regularOpeningHours.weekdayDescriptions) || [],
      mapsUri: p.googleMapsUri || '',
      summary: (p.editorialSummary && p.editorialSummary.text) || '',
      area: area_(p.addressComponents || []),
    };
  });
  return { places: places, next: body.nextPageToken || '' };
}

/** 주소 조각에서 '현 · 시 · 구' 정도만 (어느 동네인지 대충 알 수 있게). */
function area_(comps) {
  var pick = function (t) {
    for (var i = 0; i < comps.length; i++) if ((comps[i].types || []).indexOf(t) >= 0) return comps[i].longText || '';
    return '';
  };
  var out = [];
  [pick('administrative_area_level_1'), pick('locality') || pick('administrative_area_level_2'), pick('sublocality_level_1')].forEach(function (x) {
    if (x && out.indexOf(x) < 0) out.push(x);
  });
  return out.join(' · ');
}

/** 네이버 블로그 글 한 토막(태그·특수문자 정리, 90자). */
function snippet_(item) {
  if (!item) return '';
  var t = String(item.description || '').replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
  return t.length > 90 ? t.slice(0, 90) + '…' : t;
}

/** 한국어 블로그에서 '"장소 이름" 지역'이 몇 건 나오는지 + 맨 위 글 한 토막. 결과: [{n, s}|null] */
function blogCounts_(names, region) {
  var api = naverApi_();
  if (!api) return names.map(function () { return null; });
  var cache = CacheService.getScriptCache();
  var out = names.map(function () { return null; });
  var todo = [];
  names.forEach(function (n, i) {
    var short = String(n).replace(/\(.*?\)|（.*?）/g, '').replace(/\s*[\/|·].*$/, '').replace(/\s+\S*점$/, '').trim();
    var hit = cache.get(hash_('blog|' + short + '|' + region));
    if (hit !== null && hit.charAt(0) === '{') out[i] = JSON.parse(hit);
    else if (short) todo.push({ i: i, short: short });
  });
  if (!todo.length) return out;
  quota_('N', todo.length, 'NAVER_DAILY_LIMIT', 3000);
  var reqs = todo.map(function (t) {
    return {
      url: api.url + '?display=1&query=' + encodeURIComponent('"' + t.short + '" ' + region),
      headers: api.headers,
      muteHttpExceptions: true,
    };
  });
  UrlFetchApp.fetchAll(reqs).forEach(function (res, k) {
    if (res.getResponseCode() !== 200) { Logger.log('네이버 ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200)); return; }
    var j = JSON.parse(res.getContentText());
    var v = { n: Number(j.total) || 0, s: snippet_(j.items && j.items[0]) };
    out[todo[k].i] = v;
    cache.put(hash_('blog|' + todo[k].short + '|' + region), JSON.stringify(v), EXT_CACHE_SEC);
  });
  return out;
}

function quota_(name, n, prop, def) {
  var props = PropertiesService.getScriptProperties();
  var max = Number(props.getProperty(prop) || def);
  var key = 'USE_' + name + '_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('잠시 뒤 다시 시도해 주세요.');
  try {
    var used = Number(props.getProperty(key) || 0);
    if (used + n > max) throw new Error('오늘 ' + (name === 'G' ? '구글' : name === 'R' ? '이동 시간' : '네이버') + ' 조회 한도(' + max + ')를 다 썼어요. 내일 다시 해 주세요.');
    if (!used) props.getKeys().forEach(function (k) { if (k.indexOf('USE_' + name + '_') === 0 && k !== key) props.deleteProperty(k); });
    props.setProperty(key, String(used + n));
  } finally {
    lock.releaseLock();
  }
}

function cached_(key, fn) {
  var cache = CacheService.getScriptCache();
  var h = hash_(key);
  var hit = cache.get(h);
  if (hit) return JSON.parse(hit);
  var v = fn();
  var s = JSON.stringify(v);
  if (s.length < 90000) cache.put(h, s, EXT_CACHE_SEC);
  return v;
}

function hash_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
}

/** 검색어: 글자·숫자·공백·몇 가지 기호만 */
function word_(v, max) {
  return String(v || '').replace(/[^\p{L}\p{N}\s·・&'\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
