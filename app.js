/* ============================================================
 * 실루연 v4.1 — 신당 입장 · 사주 계산 · 조합형 화법 · 무료/유료 결과 · 고정 마감 오픈 특가(pricing.json)
 * 외부 라이브러리·빌드 없음. 브라우저에서 바로 실행.
 * 모든 사용자 입력은 textContent로만 화면에 넣는다 (직접 HTML 삽입 없음).
 * ============================================================ */
(function () {
  'use strict';

  const LIB = window.SILLU_LIB;

  /* ============================================================
   * 0. 작은 도구
   * ============================================================ */
  const $ = (id) => document.getElementById(id);
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== null && text !== undefined) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function hasBatchim(word) {
    const s = String(word == null ? '' : word).replace(/[^\uAC00-\uD7A3]+$/g, '');
    if (!s) return false;
    const code = s.charCodeAt(s.length - 1);
    if (code < 0xAC00 || code > 0xD7A3) return false;
    return (code - 0xAC00) % 28 !== 0;
  }
  function josa(word, a, b) { return String(word) + (hasBatchim(word) ? a : b); }
  /* v4.3 — 지문(무대 지시)은 별표를 걷어내고 이탤릭으로만 보여 준다 */
  function sd(t) { return String(t == null ? '' : t).replace(/^\s*\*+\s*/, '').replace(/\s*\*+\s*$/, '').trim(); }
  /* v4.3 — 이름이 없으면 '손님 님'이 아니라 '손님' (호칭 중복 제거) */
  function honorOf(n) { const x = String(n == null ? '' : n).trim(); return (!x || x === '손님') ? '손님' : x + ' 님'; }
  /* v4.5 — 금액(숫자+원)이 모바일에서 두 줄로 쪼개지지 않도록 nowrap span으로 감싸 넣는다 */
  function appendWonNoBreak(el, text) {
    const s = String(text == null ? '' : text);
    const re = /\d[\d,]*\s?원/g;
    let last = 0; let m; let hit = false;
    while ((m = re.exec(s)) !== null) {
      hit = true;
      if (m.index > last) el.appendChild(document.createTextNode(s.slice(last, m.index)));
      el.appendChild(h('span', 'won-nw', m[0]));
      last = m.index + m[0].length;
    }
    if (!hit) { el.textContent = s; return; }
    if (last < s.length) el.appendChild(document.createTextNode(s.slice(last)));
  }
  /* 두 문장이 같은 낱말을 겹쳐 읽히는지 (예: 기질 '기준' + 재능 '기준') */
  function overlaps2(a, b) {
    const x = String(a || ''), y = String(b || '');
    for (let i = 0; i < x.length - 1; i++) { if (y.indexOf(x.slice(i, i + 2)) >= 0) return true; }
    return false;
  }
  /* v4.3 — 2027년 입춘 2027-02-04 10:46 KST. 그전까지 세운은 병오년, 이후 정미년. */
  const IPCHUN_2027_MS = Date.parse('2027-02-04T10:46:00+09:00');
  function flowYearKicker(nowMs) { return (nowMs || Date.now()) >= IPCHUN_2027_MS ? '2027 정미년 흐름' : '2027 흐름 · 병오년 끝자리'; }
  function flowYearNote(nowMs) {
    return (nowMs || Date.now()) >= IPCHUN_2027_MS
      ? '2027년은 정미년 — 입춘부터 정미년의 열두 달이 열렸어요. 달마다 흐르는 기운이 달라요.'
      : '지금은 병오년의 마지막 달이에요. 2027년 입춘이 지나면 정미년이 열려요 — 달마다 흐르는 기운이 달라요.';
  }
  function fnv1a(str) {
    let hsh = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      hsh ^= s.charCodeAt(i);
      hsh = Math.imul(hsh, 0x01000193);
    }
    return hsh >>> 0;
  }
  function normalizeConcern(text) { return String(text || '').replace(/\s+/g, '').toLowerCase(); }

  /* 금기 필터 — 결과 단계 검사 (작성 문장에 걸리는 말이 없는지 한 번 더) */
  function cleanText(text) {
    let t = String(text == null ? '' : text);
    const F = LIB.FILTER;
    for (let i = 0; i < F.block.length; i++) {
      if (F.block[i].test(t)) {
        t = t.replace(new RegExp(F.block[i].source, 'g'), '');
      }
    }
    Object.keys(F.swap).forEach((k) => { t = t.split(k).join(F.swap[k]); });
    return t;
  }

  /* ============================================================
   * 1. 음양력 표 (한국천문연구원 기준, 1940~2012) — v3 검증 엔진 이전
   * ============================================================ */
  const LUNAR_ROWS = [
    [1940, 38, 0, 1323], [1941, 392, 6, 2651], [1942, 776, 0, 2413], [1943, 1131, 0, 2922],
    [1944, 1486, 4, 6996], [1945, 1870, 0, 2980], [1946, 2224, 0, 2889], [1947, 2578, 2, 6803],
    [1948, 2962, 0, 2709], [1949, 3316, 7, 5419], [1950, 3700, 0, 1325], [1951, 4054, 0, 2733],
    [1952, 4409, 5, 5482], [1953, 4793, 0, 3506], [1954, 5148, 0, 3492], [1955, 5502, 3, 7497],
    [1956, 5886, 0, 3402], [1957, 6240, 8, 6805], [1958, 6624, 0, 2710], [1959, 6978, 0, 1366],
    [1960, 7332, 6, 2741], [1961, 7716, 0, 2773], [1962, 8071, 0, 1746], [1963, 8425, 4, 3749],
    [1964, 8809, 0, 3749], [1965, 9164, 0, 3658], [1966, 9518, 3, 3222], [1967, 9901, 0, 2715],
    [1968, 10256, 7, 5462], [1969, 10640, 0, 1386], [1970, 10994, 0, 2905], [1971, 11349, 5, 5970],
    [1972, 11733, 0, 1874], [1973, 12087, 0, 1829], [1974, 12441, 4, 5707], [1975, 12825, 0, 2635],
    [1976, 13179, 8, 4779], [1977, 13563, 0, 685], [1978, 13917, 0, 1387], [1979, 14272, 6, 2921],
    [1980, 14656, 0, 3497], [1981, 15011, 0, 3474], [1982, 15365, 4, 6949], [1983, 15749, 0, 3365],
    [1984, 16103, 10, 6733], [1985, 16487, 0, 2646], [1986, 16841, 0, 694], [1987, 17195, 6, 5549],
    [1988, 17580, 0, 1748], [1989, 17934, 0, 3497], [1990, 18289, 5, 7570], [1991, 18673, 0, 3730],
    [1992, 19027, 0, 3366], [1993, 19381, 3, 2646], [1994, 19764, 0, 2647], [1995, 20119, 8, 4790],
    [1996, 20503, 0, 2906], [1997, 20858, 0, 1748], [1998, 21212, 5, 3785], [1999, 21596, 0, 1865],
    [2000, 21950, 0, 1683], [2001, 22304, 4, 5415], [2002, 22688, 0, 1323], [2003, 23042, 0, 2651],
    [2004, 23397, 2, 5466], [2005, 23781, 0, 874], [2006, 24135, 7, 6997], [2007, 24520, 0, 2980],
    [2008, 24874, 0, 2889], [2009, 25228, 5, 6803], [2010, 25612, 0, 2709], [2011, 25966, 0, 1325],
    [2012, 26320, 3, 2653]
  ];
  const LUNAR_BY_YEAR = {};
  LUNAR_ROWS.forEach((r) => { LUNAR_BY_YEAR[r[0]] = r; });
  const DAY_MS = 86400000;
  const EPOCH_1940_DAYS = Date.UTC(1940, 0, 1) / DAY_MS;
  function utcDayNum(y, m, d) { return Date.UTC(y, m - 1, d) / DAY_MS; }
  function lunarMonthIndex(row, m, isLeap) {
    const ld = row[2];
    let i = 0;
    for (let mm = 1; mm <= 12; mm++) {
      if (mm === m) {
        if (isLeap) { if (ld !== m) return -1; return i + 1; }
        return i;
      }
      i++;
      if (mm === ld) i++;
    }
    return -1;
  }
  function lunarMonthLength(row, m, isLeap) {
    const idx = lunarMonthIndex(row, m, isLeap);
    if (idx < 0) return 0;
    return ((row[3] >> idx) & 1) ? 30 : 29;
  }
  function lunarToSolar(ly, lm, ld, isLeap) {
    if (ly < 1940 || ly > 2012) return { error: '음력 변환은 1940년~2012년 출생까지 지원해요.' };
    const row = LUNAR_BY_YEAR[ly];
    if (!row) return { error: '음력 변환 표에 없는 연도예요.' };
    const idx = lunarMonthIndex(row, lm, isLeap);
    if (idx < 0) return { error: '음력 ' + ly + '년 ' + lm + '월은 윤달이 아니에요. 윤달 여부를 다시 확인해 주세요.' };
    const len = lunarMonthLength(row, lm, isLeap);
    if (ld < 1 || ld > len) return { error: '음력 ' + ly + '년 ' + lm + '월' + (isLeap ? '(윤달)' : '') + '은 ' + len + '일까지 있어요. 날짜를 다시 확인해 주세요.' };
    let offset = 0;
    for (let i = 0; i < idx; i++) offset += ((row[3] >> i) & 1) ? 30 : 29;
    const dayNum = Math.round(EPOCH_1940_DAYS) + row[1] + offset + (ld - 1);
    const dt = new Date(dayNum * DAY_MS);
    return { solar: { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() } };
  }

  /* ============================================================
   * 2. 만세력 계산 (연주·월주·일주·시주·오행·십신·강약)
   * ============================================================ */
  const STEMS = '갑을병정무기경신임계';
  const STEM_HANJA = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const BRANCHES = '자축인묘진사오미신유술해';
  const BRANCH_ANIMAL = ['쥐', '소', '범', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  const ELEMENT_ORDER = ['목', '화', '토', '금', '수'];
  const STEM_ELEMENT = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  const BRANCH_ELEMENT = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  const GENERATES = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };
  const CONTROLS = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };

  function tenGod(dayStem, targetStem) {
    const de = STEM_ELEMENT[dayStem], te = STEM_ELEMENT[targetStem];
    const same = (dayStem % 2) === (targetStem % 2);
    const dEl = ELEMENT_ORDER[de], tEl = ELEMENT_ORDER[te];
    if (dEl === tEl) return same ? '비견' : '겁재';
    if (GENERATES[dEl] === tEl) return same ? '식신' : '상관';
    if (CONTROLS[dEl] === tEl) return same ? '편재' : '정재';
    if (CONTROLS[tEl] === dEl) return same ? '편관' : '정관';
    return same ? '편인' : '정인';
  }
  function monthOrder(md) {
    if (md >= 1207) return 10;
    if (md >= 1107) return 9;
    if (md >= 1008) return 8;
    if (md >= 908) return 7;
    if (md >= 808) return 6;
    if (md >= 707) return 5;
    if (md >= 606) return 4;
    if (md >= 506) return 3;
    if (md >= 405) return 2;
    if (md >= 306) return 1;
    if (md >= 204) return 0;
    if (md >= 106) return 11;
    return 10;
  }
  function dayPillar(y, m, d) {
    const delta = utcDayNum(y, m, d) - utcDayNum(2026, 2, 17);
    const n = ((58 + delta) % 60 + 60) % 60;
    return { stem: n % 10, branch: n % 12, index: n };
  }
  function monthPillarOf(sajuYear, k) {
    const ys = ((sajuYear - 4) % 10 + 10) % 10;
    const stem = ((ys % 5) * 2 + 2 + k) % 10;
    const branch = (2 + k) % 12;
    return { stem, branch };
  }
  function computeMonthPillar(y, m, d) {
    const md = m * 100 + d;
    const sajuYear = md < 204 ? y - 1 : y;
    const k = monthOrder(md);
    const mp = monthPillarOf(sajuYear, k);
    return { stem: mp.stem, branch: mp.branch, ganji: STEMS[mp.stem] + BRANCHES[mp.branch], k };
  }

  /* 천을귀인 · 도화 (일간·일지 기준) */
  const CHEONEUL = { 0: [1, 7], 1: [0, 8], 2: [11, 9], 3: [11, 9], 4: [1, 7], 5: [0, 8], 6: [1, 7], 7: [6, 2], 8: [5, 3], 9: [5, 3] };
  const DOHWA_MAP = { 8: 9, 0: 9, 4: 9, 2: 3, 6: 3, 10: 3, 5: 6, 9: 6, 1: 6, 11: 0, 3: 0, 7: 0 };

  function computeChart(inp) {
    const solar = inp.solar;
    const md = solar.m * 100 + solar.d;
    const sajuYear = md < 204 ? solar.y - 1 : solar.y;
    const yearStem = ((sajuYear - 4) % 10 + 10) % 10;
    const yearBranch = ((sajuYear - 4) % 12 + 12) % 12;
    const k = monthOrder(md);
    const mp = monthPillarOf(sajuYear, k);
    const day = dayPillar(solar.y, solar.m, solar.d);
    let hour = null;
    if (inp.hourBranch !== null && inp.hourBranch !== undefined) {
      hour = { stem: ((day.stem % 5) * 2 + inp.hourBranch) % 10, branch: inp.hourBranch };
    }
    const pillars = [
      { label: '연주', stem: yearStem, branch: yearBranch },
      { label: '월주', stem: mp.stem, branch: mp.branch },
      { label: '일주', stem: day.stem, branch: day.branch, isDay: true },
      { label: '시주', stem: hour ? hour.stem : null, branch: hour ? hour.branch : null }
    ];
    const els = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    pillars.forEach((p) => {
      if (p.stem === null) return;
      els[ELEMENT_ORDER[STEM_ELEMENT[p.stem]]]++;
      els[ELEMENT_ORDER[BRANCH_ELEMENT[p.branch]]]++;
    });
    const total = inp.hourBranch === null || inp.hourBranch === undefined ? 6 : 8;
    const counts = ELEMENT_ORDER.map((e) => els[e]);
    const maxC = Math.max.apply(null, counts);
    const minC = Math.min.apply(null, counts);
    const strongest = ELEMENT_ORDER.filter((e) => els[e] === maxC);
    const weakest = ELEMENT_ORDER.filter((e) => els[e] === minC);
    const missing = ELEMENT_ORDER.filter((e) => els[e] === 0);
    const needed = missing.length ? missing[0] : weakest[0];
    const dayEl = ELEMENT_ORDER[STEM_ELEMENT[day.stem]];
    const supportEl = ELEMENT_ORDER.filter((e) => GENERATES[e] === dayEl)[0];
    const supportCount = els[dayEl] + els[supportEl];
    const supportPct = Math.round((supportCount / total) * 100);
    const strength = supportPct >= 55 ? '신강' : (supportPct < 35 ? '신약' : '중화');
    const monthBranch = mp.branch;
    const monthElement = ELEMENT_ORDER[BRANCH_ELEMENT[monthBranch]];
    const iljiElement = ELEMENT_ORDER[BRANCH_ELEMENT[day.branch]];
    const mainGod = tenGod(day.stem, mp.stem);

    const allBranches = [yearBranch, mp.branch, day.branch];
    if (hour) allBranches.push(hour.branch);
    const cheon = CHEONEUL[day.stem].some((b) => allBranches.indexOf(b) >= 0);
    const dohwa = allBranches.indexOf(DOHWA_MAP[day.branch]) >= 0;

    const warnings = [];
    const bounds = [[1, 6], [2, 4], [3, 6], [4, 5], [5, 6], [6, 6], [7, 7], [8, 8], [9, 8], [10, 8], [11, 7], [12, 7]];
    let near = null;
    for (let i = 0; i < bounds.length; i++) {
      const diff = Math.abs(utcDayNum(solar.y, solar.m, solar.d) - utcDayNum(solar.y, bounds[i][0], bounds[i][1]));
      if (diff <= 2) { near = bounds[i][0] + '월 ' + bounds[i][1] + '일'; break; }
    }
    if (near) warnings.push('절입 경계 부근(' + near + ' 무렵) 출생이에요. 절기 날짜는 평균 근사치라서 연주·월주가 하루 차이로 달라질 수 있어요.');
    if (solar.m === 2 && solar.d === 4) warnings.push('2월 4일은 입춘일이에요. 입춘 시각(예: 2027년은 10:46 KST) 전에 태어났다면 연주는 전 해 간지(병오년), 지난 뒤라면 새 해 간지(정미년)로 봐요. 태어난 시각을 넣으면 더 정확해요.');
    if (inp.hourBranch === 0) warnings.push('자시(23:00~01:00) 출생이에요. 23시대 출생은 일주를 다음 날로 보는 유파가 있어 결과가 달라질 수 있어요. 이 화면은 자정 기준 일주로 봤어요.');
    if (inp.calendar === 'lunar' && inp.lunar) warnings.push('음력 ' + inp.lunar.y + '년 ' + inp.lunar.m + '월 ' + inp.lunar.d + '일' + (inp.lunar.leap ? '(윤달)' : '') + '을 양력 ' + solar.y + '년 ' + solar.m + '월 ' + solar.d + '일로 바꿔 계산했어요.');
    if (inp.hourBranch === null || inp.hourBranch === undefined) warnings.push('출생 시각을 몰라 시주를 뺀 여섯 글자로 봤어요. 시주에 기대는 해석은 넣지 않았어요.');

    const stopContact = !!inp.stopContact || detectStopContact(inp.concern, inp.category);
    const selfHarm = detectSelfHarm(inp.concern);

    return {
      stopContact, selfHarm, input: inp, solar, sajuYear,
      day: { stem: day.stem, branch: day.branch, index: day.index, ganzhi: STEMS[day.stem] + BRANCHES[day.branch] },
      pillars, els, total, counts, strongest, weakest, missing, needed,
      dayEl, supportEl, supportCount, supportPct, strength,
      monthBranch, monthElement, iljiElement, mainGod, cheon, dohwa, warnings,
      coreKey: [solar.y, solar.m, solar.d, inp.hourBranch == null ? 'x' : inp.hourBranch, inp.gender || 'x'].join('-')
    };
  }

  /* 거절·차단·연락 중단 안전 분기 감지 */
  const STOP_TEXT_PATTERNS = [
    '연락하지마', '연락하지말', '연락을그만', '연락그만', '그만연락', '연락말라', '연락중단',
    '연락을끊', '연락끊', '연락받지마', '연락하지말아', '접근금지', '차단',
    '그만해', '그만보자', '그만하', '헤어지자', '부담스럽', '거절', '싫다고', '싫대', '꺼져', '꺼지라',
    '스토킹', '안본다', '안본대', '안보겠', '안만나', '다신', '보지말', '만나지말', '끝내자', '손절'
  ];
  const STOP_TEXT_STRONG_FOR_ANY_CATEGORY = [
    '연락하지마', '연락그만', '그만연락', '연락말라', '그만해', '헤어지자', '부담스럽', '거절', '싫다고',
    '꺼져', '스토킹', '다신', '보지말', '만나지말', '연락끊', '연락을끊', '접근금지'
  ];
  function detectStopContact(text, category) {
    const t = normalizeConcern(text);
    if (!t) return false;
    if (STOP_TEXT_PATTERNS.some((p) => t.indexOf(p) >= 0)) {
      if (category === 'contact') return true;
      if (STOP_TEXT_STRONG_FOR_ANY_CATEGORY.some((p) => t.indexOf(p) >= 0)) return true;
      if (t.indexOf('차단') >= 0 && /(연락|카톡|번호|상대|문자|dm|연인|애인)/.test(t)) return true;
      return false;
    }
    return false;
  }

  /* 자해·자살 표현 감지 — 입력에 실제 표현이 있을 때만 최소 안내가 조용히 뜬다.
     일반 고민·거절·차단 화면에는 이 안내와 번호가 나오지 않는다. */
  const SELF_HARM_PATTERNS = [
    '죽고싶', '자해', '자살', '살기싫', '끝내고싶', '사라지고싶', '목숨', '뛰어내', '죽을까',
    '자결', '죽어버리', '죽여줘', '생을마감', '더이상못살', '죽는게나', '죽겠'
  ];
  function detectSelfHarm(text) {
    const t = normalizeConcern(text);
    if (!t) return false;
    return SELF_HARM_PATTERNS.some((p) => t.indexOf(p) >= 0);
  }

  /* ============================================================
   * 2.5 가격 · 오픈 특가 (pricing.json — 실제 고정 마감, 리셋 없음)
   * ------------------------------------------------------------
   * - 가격과 마감 시각은 오너가 pricing.json의 숫자·날짜만 바꿔 수정한다 (PRICING_GUIDE.md).
   * - 마감 시각(saleEndIso)을 지나면 표시 가격·결제 금액이 자동으로 regularPrice로
   *   바뀌고 특가 배너·카운트다운은 조용히 내려간다.
   * - 남은 시간은 저장하지 않고 매번 "고정 마감 시각 - 현재 시각"으로만 계산한다.
   *   (새로고침·재방문해도 늘어나지 않음 — 가짜 리셋 타이머 없음)
   * ============================================================ */
  const PRICING_FALLBACK = {
    saleEnabled: true,
    label: '달실당 오픈 특가',
    salePrice: 14900,
    regularPrice: 24900,
    saleEndIso: '2027-01-31T23:59:59+09:00',
    afterSaleNotice: '2월 1일부터 24,900원으로 전환 예정',
    showCountdown: true
  };
  const PRICING = { data: PRICING_FALLBACK, endMs: Date.parse(PRICING_FALLBACK.saleEndIso), loaded: false };

  function cleanPrice(v, fallback) {
    const n = Number(v);
    return (Number.isInteger(n) && n >= 0 && n <= 1000000) ? n : fallback;
  }
  function cleanLine(v, max, fallback) {
    return (typeof v === 'string' && v.trim()) ? v.trim().slice(0, max) : fallback;
  }
  function setPricing(raw) {
    const d = PRICING_FALLBACK;
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    const endMs = typeof src.saleEndIso === 'string' ? Date.parse(src.saleEndIso) : NaN;
    PRICING.data = {
      saleEnabled: src.saleEnabled === true,
      label: cleanLine(src.label, 40, d.label),
      salePrice: cleanPrice(src.salePrice, d.salePrice),
      regularPrice: cleanPrice(src.regularPrice, d.regularPrice),
      saleEndIso: Number.isFinite(endMs) ? src.saleEndIso : d.saleEndIso,
      afterSaleNotice: cleanLine(src.afterSaleNotice, 120, d.afterSaleNotice),
      showCountdown: src.showCountdown !== false
    };
    PRICING.endMs = Date.parse(PRICING.data.saleEndIso);
    PRICING.loaded = true;
  }
  function loadPricing() {
    return fetch('/pricing.json', { cache: 'no-store' })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((json) => { setPricing(json); return PRICING.data; })
      .catch(() => { setPricing(null); return PRICING.data; });
  }
  function isSaleActive(now) {
    const d = PRICING.data;
    return d.saleEnabled === true && Number.isFinite(PRICING.endMs) && now < PRICING.endMs && d.salePrice < d.regularPrice;
  }
  function currentPrice() {
    return isSaleActive(Date.now()) ? PRICING.data.salePrice : PRICING.data.regularPrice;
  }
  function formatWon(n) {
    const s = String(Math.max(0, Math.round(Number(n) || 0)));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  /* 마감일만 깔끔하게 — showCountdown:false 일 때 카운트다운 대신 보여 준다 (KST) */
  function formatDeadline(iso) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    const k = new Date(ms + 9 * 3600 * 1000);
    return k.getUTCFullYear() + '년 ' + (k.getUTCMonth() + 1) + '월 ' + k.getUTCDate() + '일 ' + pad2(k.getUTCHours()) + ':' + pad2(k.getUTCMinutes()) + '까지';
  }
  function formatRemaining(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hh = Math.floor((total % 86400) / 3600);
    const mm = Math.floor((total % 3600) / 60);
    const ss = total % 60;
    return 'D-' + days + ' · ' + pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
  }

  /* 오픈 특가 배너 — 주홍 인주 테두리 + 금빛 숫자 카운트다운. 마감 후에는 hidden 처리된다.
     v4.3: pricing.json 의 showCountdown 토글 — false면 초읽기 대신 마감일만 깔끔하게.
     variant 'offer' 는 가격을 옆 price-row에서 따로 보여 주므로 배너는 특가 안내·마감·전환 안내만 담는다. */
  function buildTimesale(variant) {
    const d = PRICING.data;
    const v = variant || 'inline';
    const box = h('aside', 'timesale timesale-' + v);
    box.setAttribute('aria-label', '오픈 특가 안내');
    box.dataset.saleEnd = d.saleEndIso;
    box.dataset.countdown = d.showCountdown ? 'on' : 'off';

    const top = h('div', 'ts-top');
    top.appendChild(h('span', 'ts-label', d.label));
    if (d.showCountdown) {
      const left = h('span', 'ts-left');
      left.appendChild(h('span', 'ts-left-k', '남은 시간'));
      left.appendChild(h('b', 'ts-count', formatRemaining(PRICING.endMs - Date.now())));
      top.appendChild(left);
    } else {
      const left = h('span', 'ts-left');
      left.appendChild(h('span', 'ts-left-k', '마감'));
      left.appendChild(h('b', 'ts-deadline-v', formatDeadline(d.saleEndIso)));
      top.appendChild(left);
    }
    box.appendChild(top);

    if (v !== 'offer') {
      const main = h('div', 'ts-main');
      const price = h('span', 'ts-price');
      const num = h('span', 'ts-num', formatWon(d.salePrice));
      num.setAttribute('data-price-now', '1');
      price.appendChild(num);
      price.appendChild(h('span', 'ts-won', '원'));
      main.appendChild(price);
      const noticeEl = h('span', 'ts-notice');
      appendWonNoBreak(noticeEl, d.afterSaleNotice);
      main.appendChild(noticeEl);
      box.appendChild(main);
    } else {
      const noticeOffer = h('p', 'ts-notice ts-notice-offer');
      appendWonNoBreak(noticeOffer, d.afterSaleNotice);
      box.appendChild(noticeOffer);
    }

    box.appendChild(h('p', 'ts-honest', '마감 시각이 지나면 실제로 정가로 바뀌어요 · 타이머는 다시 시작되지 않아요.'));
    return box;
  }

  /* 1초마다: 남은 시간 갱신 + 마감 시각을 지나면 가격/배너 자동 전환 */
  function refreshTimesale() {
    const now = Date.now();
    const d = PRICING.data;
    const active = isSaleActive(now);
    const priceTxt = formatWon(active ? d.salePrice : d.regularPrice);
    const countTxt = active ? formatRemaining(PRICING.endMs - now) : '';

    const boxes = document.querySelectorAll('.timesale');
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      b.hidden = !active;
      if (!active) continue;
      b.dataset.saleEnd = d.saleEndIso;
      const label = b.querySelector('.ts-label');
      if (label && label.textContent !== d.label) label.textContent = d.label;
      const notice = b.querySelector('.ts-notice');
      if (notice && notice.textContent !== d.afterSaleNotice) { clear(notice); appendWonNoBreak(notice, d.afterSaleNotice); }
      const c = b.querySelector('.ts-count');
      if (c && countTxt && c.textContent !== countTxt) c.textContent = countTxt;
      const p = b.querySelector('.ts-num');
      if (p && p.textContent !== priceTxt) p.textContent = priceTxt;
    }

    const nowEls = document.querySelectorAll('[data-price-now]');
    for (let i = 0; i < nowEls.length; i++) {
      if (nowEls[i].textContent !== priceTxt) nowEls[i].textContent = priceTxt;
      nowEls[i].classList.toggle('is-sale', active);
    }
    const tplEls = document.querySelectorAll('[data-price-label]');
    for (let i = 0; i < tplEls.length; i++) {
      const txt = tplEls[i].getAttribute('data-price-label').replace('{price}', priceTxt);
      if (tplEls[i].textContent !== txt) { clear(tplEls[i]); appendWonNoBreak(tplEls[i], txt); }
      tplEls[i].classList.toggle('is-sale', active);
    }
  }

  /* ============================================================
   * 3. 상태와 화면
   * ============================================================ */
  const state = {
    view: 'door',
    guide: 'seoha',
    threadPicked: null,
    gender: null,
    category: null,
    questionIndex: null,
    chart: null,
    unlocked: false,
    unlockedBy: null,
    portraitType: 'next',
    payMethod: null,
    payPhone: '',
    payConsent: false,
    introTimers: [],
    screenTimer: null
  };

  const VIEWS = ['door', 'intro', 'intake', 'result', 'offer', 'report'];
  const SHOW_TOPBAR = { intake: true, result: true, offer: true, report: true };

  function showView(name) {
    state.view = name;
    VIEWS.forEach((v) => {
      const el = $('view-' + v);
      if (el) el.hidden = (v !== name);
    });
    const tb = $('topbar');
    tb.hidden = !SHOW_TOPBAR[name];
    $('siteFooter').hidden = !SHOW_TOPBAR[name];
    $('guideChipName').textContent = LIB.GUIDES[state.guide].name;
    window.scrollTo(0, 0);
    refreshTimesale();
  }

  /* ============================================================
   * 3.5 재방문자 세션 — 내 사주 이어보기
   *   본인 기기 브라우저(localStorage)에만 저장한다. 외부 전송 0.
   *   '문을 열다'는 여전히 인트로 4막을 무조건 재생하고,
   *   '내 사주 이어보기 · 봉인 풀기'만 생일 재입력 없이 결과로 직행한다.
   * ============================================================ */
  const SESSION_KEY = 'silluyeon_saved_session';
  function saveSession() {
    try {
      if (!state.chart || !state.chart.input) return;
      const inp = state.chart.input;
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        v: 1,
        savedAt: Date.now(),
        input: {
          name: inp.name || '',
          calendar: inp.calendar === 'lunar' ? 'lunar' : 'solar',
          solar: inp.solar || null,
          lunar: inp.lunar || null,
          hourBranch: (inp.hourBranch === undefined ? null : inp.hourBranch),
          gender: (inp.gender === undefined ? null : inp.gender),
          category: inp.category || null,
          questionIndex: (inp.questionIndex === undefined ? null : inp.questionIndex),
          concern: inp.concern || '',
          stopContact: !!inp.stopContact
        },
        guide: state.guide,
        portraitType: state.portraitType,
        threadPicked: state.threadPicked || null
      }));
    } catch (e) { /* 저장 공간이 없거나 막혀 있으면 조용히 넘어간다 */ }
  }
  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const sess = JSON.parse(raw);
      if (!sess || sess.v !== 1 || !sess.input || !sess.input.solar) return null;
      return sess;
    } catch (e) { return null; }
  }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* 무시 */ } }
  function restoreSession(sess) {
    state.guide = sess.guide === 'yeonwoo' ? 'yeonwoo' : 'seoha';
    state.portraitType = sess.portraitType || 'next';
    state.threadPicked = sess.threadPicked || null;
    state.category = sess.input.category || null;
    state.questionIndex = (sess.input.questionIndex === undefined ? null : sess.input.questionIndex);
    state.gender = (sess.input.gender === undefined ? null : sess.input.gender);
    state.unlocked = false;
    state.unlockedBy = null;
    state.payMethod = null;
    state.payPhone = '';
    state.payConsent = false;
    state.chart = computeChart(sess.input);
    state.reading = buildReading(state.chart);
  }
  function openResume() {
    const sess = loadSession();
    if (!sess) return;
    restoreSession(sess);
    showView('result');
    renderResult();
  }
  function refreshResumeButton() {
    const box = $('doorResume');
    if (!box) return;
    const sess = loadSession();
    if (!sess) { box.hidden = true; return; }
    const inp = sess.input;
    const nm = String(inp.name || '').trim() || '손님';
    let catName = '사주';
    if (inp.stopContact) catName = '끊긴 자리';
    else if (inp.category && LIB.CATS[inp.category]) catName = LIB.CATS[inp.category].name;
    const sub = $('doorResumeSub');
    if (sub) sub.textContent = nm + ' · ' + catName;
    box.hidden = false;
  }

  /* ============================================================
   * 4. 결과 문장 조립 (buildReading)
   * ============================================================ */
  const OPEN_GODS = ['식신', '정재', '정관', '정인'];
  const BLOCK_GODS = ['편관', '겁재', '상관', '편인'];

  function getYearMonths(chart) {
    const list = [];
    for (let m = 1; m <= 12; m++) {
      const mp = computeMonthPillar(2027, m, 15);
      const tg = tenGod(chart.day.stem, mp.stem);
      const tone = LIB.TEN_GOD_MONTH[tg] || LIB.TEN_GOD_MONTH.정인;
      list.push({
        month: m, ganji: mp.ganji + '월', tenGod: tg, title: tone[0], desc: tone[1],
        focus: OPEN_GODS.indexOf(tg) >= 0,
        open: OPEN_GODS.indexOf(tg) >= 0,
        block: BLOCK_GODS.indexOf(tg) >= 0,
        dohwa: mp.branch === DOHWA_MAP[chart.day.branch],
        cheon: CHEONEUL[chart.day.stem].indexOf(mp.branch) >= 0,
        money: tg === '정재' || tg === '편재',
        doc: tg === '정인' || tg === '편인'
      });
    }
    return list;
  }
  function runText(run) { return run ? (run[0] === run[1] ? run[0] + '월' : run[0] + '~' + run[1] + '월') : ''; }
  function monthsText(list) { return list.map((m) => m + '월').join('·'); }

  /* 2027년 12개월 월운에서 문이 열리는 달·막히는 달·도화·재물·천을귀인 달을 뽑는다 */
  function analyzeFortune(chart) {
    const months = getYearMonths(chart);
    // v4.4 — 한 달에 '정체(막힘)'와 '개문·재물·도화·천을·문서'가 동시에 찍히지 않게 정리한다.
    // 막힘과 겹치면 그 달은 여는 쪽의 달로 본다 (예: 도화가 켜지는 달을 정체 구간이라고 말하지 않는다).
    months.forEach((m) => {
      if (m.block && (m.open || m.money || m.dohwa || m.cheon || m.doc)) m.block = false;
    });
    function runsOf(key) {
      const out = []; let st = null;
      for (let i = 0; i < months.length; i++) {
        if (months[i][key]) { if (st === null) st = months[i].month; }
        else if (st !== null) { out.push([st, months[i - 1].month]); st = null; }
      }
      if (st !== null) out.push([st, months[months.length - 1].month]);
      return out;
    }
    function best(runs) {
      if (!runs.length) return null;
      return runs.slice().sort((a, b) => ((b[1] - b[0]) - (a[1] - a[0])) || (a[0] - b[0]))[0];
    }
    const openRuns = runsOf('open'), blockRuns = runsOf('block');
    const openBest = best(openRuns), blockBest = best(blockRuns);
    const openMonths = months.filter((m) => m.open).map((m) => m.month);
    const blockMonths = months.filter((m) => m.block).map((m) => m.month);
    const dohwaMonths = months.filter((m) => m.dohwa).map((m) => m.month);
    const moneyMonths = months.filter((m) => m.money).map((m) => m.month);
    const docMonths = months.filter((m) => m.doc).map((m) => m.month);
    const cheonMonths = months.filter((m) => m.cheon).map((m) => m.month);
    const opening = openBest ? openBest[0] : (openMonths[0] || 1);
    const dohwa = dohwaMonths.length ? dohwaMonths[0] : opening;
    return {
      months: months, openRuns: openRuns, blockRuns: blockRuns, openBest: openBest, blockBest: blockBest,
      openMonths: openMonths, blockMonths: blockMonths, dohwaMonths: dohwaMonths,
      moneyMonths: moneyMonths, docMonths: docMonths, cheonMonths: cheonMonths,
      opening: opening, dohwa: dohwa, stagnant: blockBest, peakMonth: opening
    };
  }

  function longestRun(list) {
    let best = [], cur = [];
    for (let i = 0; i < list.length; i++) {
      if (cur.length && list[i] === cur[cur.length - 1] + 1) cur.push(list[i]);
      else cur = [list[i]];
      if (cur.length > best.length) best = cur.slice();
    }
    return best;
  }
  function runLabel(run) { return run.length > 1 ? run[0] + '~' + run[run.length - 1] + '월' : run[0] + '월'; }
  /* v4.4 — 무료 화면용. 정확한 달 숫자는 본편 월운표에서만 말한다. */
  function halfLine(months, from, to, catKey) {
    const ms = months.filter((m) => m.month >= from && m.month <= to);
    const open = ms.some((m) => m.open);
    const block = ms.filter((m) => m.block).length >= 2;
    const money = ms.some((m) => m.money);
    const dohwa = ms.some((m) => m.dohwa);
    const doc = ms.some((m) => m.doc);
    const cheon = ms.some((m) => m.cheon);
    const love = (catKey === 'contact' || catKey === 'reunion' || catKey === 'marriage' || !catKey);
    const parts = [];
    if (open) parts.push('기운이 트이는 때가 한 번 와요');
    if (block) parts.push('답이 더디게 돌아오는 정체 구간도 지나가요');
    if (money) parts.push(catKey === 'money' ? '재물이 들어오는 때가 따로 있어요' : '돈 흐름이 열리는 때도 따로 있어요');
    if (love && dohwa) parts.push('인연의 기운이 켜지는 때가 있어요');
    if (!love && catKey === 'career' && doc) parts.push('문서운이 드는 때가 있어요');
    if (catKey === 'family' && cheon) parts.push('귀인이 곁에 드는 때가 있어요');
    if (!parts.length) parts.push('기운이 고르게 흐르는 구간이에요');
    return parts.join(', ') + '.';
  }

  function timingText(f, catKey) {
    const love = (catKey === 'contact' || catKey === 'reunion' || catKey === 'marriage' || !catKey);
    let body = '한 해에 문이 트이는 때가 한 번 오고, 모든 달이 같은 흐름은 아니에요.';
    if (love) body = '한 해에 문이 트이는 때가 한 번 오고, 인연의 기운이 켜지는 달은 따로 있어요.';
    else if (catKey === 'money') body = '한 해에 돈줄이 열리는 때가 한 번 오고, 새는 구멍을 막아야 할 때도 따로 있어요.';
    else if (catKey === 'career') body = '한 해에 문이 트이는 때와 문서운이 드는 때가 따로 있어요.';
    else if (catKey === 'family') body = '한 해에 귀인이 곁에 드는 때가 한 번 오고, 사람의 결이 흔들리는 때도 있어요.';
    return body + ' 정확한 달은 본편 월운표에서 확인해요.';
  }

  function buildTokens(r) {
    const f = r.fortune;
    const fy = r.fateByType || {};
    const flow = LIB.ELEM_FLOW[r.chart.iljiElement];
    return {
      name: r.name,
      honor: r.honor || honorOf(r.name),
      open: f.opening + '월',
      openRange: f.openBest ? runText(f.openBest) : (f.opening + '월'),
      stagnant: f.stagnant ? runText(f.stagnant) : '이번 계절',
      dohwa: f.dohwa + '월',
      money: f.moneyMonths.length ? monthsText(f.moneyMonths.slice(0, 2)) : (f.opening + '월'),
      thread: r.sajuThread.name,
      fateFace: r.fateElem.face,
      fateMood: r.fateElem.mood,
      fateJob: r.fateElem.job,
      fateMeet: fy.meet || '',
      fateCaution: fy.caution || '',
      flowMoney: flow.money,
      flowCareer: flow.career
    };
  }
  function fillTokens(text, tokens) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(tokens, k) ? tokens[k] : m;
    });
  }

  /* v4.4 — 노바 전략실이 직접 쓴 무료 ② '지금 실이 걸린 자리' 십신별 문장 (서하 해요체 / 연우 해라체) */
  const STUCK_FREE = {
    비견: ['내 방식', '혼자 다 쥐려다 손이 묶였어요.', '혼자 다 쥐려다 손이 묶였다.'],
    겁재: ['비교와 경쟁', '남의 속도를 보느라 내 걸음이 흔들려요.', '남의 속도 보느라 네 걸음이 흔들린다.'],
    식신: ['느슨한 마무리', '좋은 것을 품고만 있어 밖에서 잘 안 보여요.', '좋은 걸 품고만 있어 밖에서 안 보인다.'],
    상관: ['앞선 말', '답답함이 말끝에 실려 문이 좁아졌어요.', '답답함이 말끝에 실려 문이 좁아졌다.'],
    편재: ['흩어진 관심', '잡고 싶은 게 많아 힘이 갈라졌어요.', '잡고 싶은 게 많아 힘이 갈라졌다.'],
    정재: ['지나친 계산', '잃지 않으려다 한 걸음이 늦어지고 있어요.', '안 잃으려다 한 걸음이 늦어진다.'],
    편관: ['눌린 긴장', '버티는 데 힘을 써서 나아갈 틈이 없어요.', '버티는 데 힘 쓰느라 나갈 틈이 없다.'],
    정관: ['체면과 책임', '바른 답을 찾느라 원하는 답을 미뤘어요.', '바른 답 찾느라 원하는 답을 미뤘다.'],
    편인: ['깊은 의심', '속뜻을 헤아리다 생각 안에 머물렀어요.', '속뜻 헤아리다 생각 안에 갇혔다.'],
    정인: ['기다리는 마음', '확신이 오길 기다리며 발을 아끼고 있어요.', '확신 오길 기다리며 발을 아낀다.']
  };
  function stuckSentence(god, guide) {
    const t = STUCK_FREE[god] || STUCK_FREE.정인;
    const label = t[0];
    if (guide === 'yeonwoo') return '지금 실이 걸린 자리는 ‘' + label + (hasBatchim(label) ? '’이다. ' : '’다. ') + t[2];
    return '지금 실이 걸린 자리는 ‘' + label + (hasBatchim(label) ? '’이에요. ' : '’예요. ') + t[1];
  }

  function buildReading(chart) {
    const inp = chart.input;
    const stop = chart.stopContact;
    const guide = LIB.GUIDES[state.guide];
    const catKey = stop ? null : (inp.category || null);
    const cat = stop ? LIB.STOP : (LIB.CATS[catKey] || LIB.CATS.contact);
    const qList = stop ? null : LIB.Q[cat.key];
    const q = stop ? null : (inp.questionIndex != null && qList && qList[inp.questionIndex] ? qList[inp.questionIndex] : cat.fallback);
    const ilju = LIB.ILJU[chart.day.index];
    const stem = LIB.STEM[STEMS[chart.day.stem]];
    const mb = LIB.MONTH_BRANCH[chart.monthBranch];
    const god = chart.mainGod;
    const godPair = stop ? ['끊김의 달', '그 계절의 흐름'] : LIB.TEN_GOD_CN[god][cat.key];
    const phaseIdx = fnv1a(chart.coreKey + '|' + (catKey || 'stop')) % LIB.PHASES.length;
    const phase = LIB.PHASES[phaseIdx];
    const tempo = LIB.TEMPO[phase][cat.key || 'reunion'];
    const sajuThread = LIB.THREADS[LIB.THREAD_BY_ELEMENT[chart.iljiElement]];
    const pickedThread = state.threadPicked ? LIB.THREADS[state.threadPicked] : null;
    const nameRaw = String(inp.name || '').trim();
    const name = nameRaw ? nameRaw.slice(0, 16) : '손님';
    const honor = honorOf(name);
    const namer = (txt) => String(txt).split('{name}').join(name);
    const catView = CAT_VIEW[catKey || (stop ? 'reunion' : 'contact')] || CAT_VIEW.contact;
    /* v4.4 — 아틀라스 리서치랩이 쓴 서하/연우 별도 원고 (src/lib-copy44.js) */
    const C44 = window.Sillu44Copy || null;
    const gKey = state.guide === 'yeonwoo' ? 'yeonwoo' : 'seoha';
    const v44 = C44 ? C44.voice[gKey] : null;
    const topicName44 = (!stop && catKey && LIB.CATS[catKey]) ? LIB.CATS[catKey].name : '연락·썸';
    const t44 = C44 ? (C44.topics[topicName44] || C44.topics['연락·썸']) : null;

    const seed = fnv1a(chart.coreKey + '|' + (catKey || 'stop') + '|' + state.guide + '|' + (inp.questionIndex != null ? inp.questionIndex : 'x') + '|' + normalizeConcern(inp.concern));
    const idiomA = namer(LIB.IDIOMS[seed % LIB.IDIOMS.length]);
    const idiomB = namer(LIB.IDIOMS[(seed >> 4) % LIB.IDIOMS.length]);

    const fortune = analyzeFortune(chart);
    const months = fortune.months;
    const peakMonth = fortune.opening;

    const hint = LIB.HINTS[god];
    const threadsPair = { picked: pickedThread, saju: sajuThread };

    const portType = state.portraitType || 'next';
    const fateElem = LIB.FATE[chart.iljiElement];
    const fateByType = fateElem.byType[portType];
    const sexKey = (inp.gender === 'm') ? 'f' : 'm';
    let fateBase = 'fate-portrait';
    if (portType === 'benefactor') fateBase = 'fate-portrait-benefactor';
    else if (sexKey === 'f') fateBase = 'fate-portrait-f';
    else fateBase = 'fate-portrait-m';

    const maskLines = stop ? LIB.STOP.masks : [
      '지금 발목을 잡는 건 ▓▓ 쪽이에요.',
      '새 인연이 문을 두드리는 달은 ▓▓▓',
      '오래 함께할 사람에게서 확인할 징조는 ▓▓▓'
    ];

    const punch = stop
      ? ((LIB.STOP.firstLines && LIB.STOP.firstLines[state.guide] && LIB.STOP.firstLines[state.guide][chart.dayEl]) || LIB.STOP.freeLines[chart.dayEl])
      : (state.guide === 'seoha' ? q.s : q.y);
    const today = stop ? { avoid: LIB.STOP.todayAvoid, attitude: LIB.STOP.todayAttitude } : { avoid: q.n, attitude: q.a };

    const reading = {
      stop, cat, catKey, q, guide, ilju, stem, mb, god, godPair, phase, tempo,
      sajuThread, pickedThread, name, honor, namer, idiomA, idiomB, months, peakMonth, hint,
      fateElem, fateByType, fateBase, maskLines, punch, today, catView,
      seed, guideName: guide.name, chart, fortune, selfHarm: !!chart.selfHarm
    };
    reading.tokens = buildTokens(reading);
    reading.timingLine = timingText(fortune, catKey);

    reading.natureLines = [
      ilju.gz + ' — ' + ilju.img + '. ' + ilju.str,
      '일간은 ' + stem.hanja + ' ' + STEMS[chart.day.stem] + '(' + stem.element + ') ' + stem.image + '. ' + stem.traits,
      mb.season + '에 태어나 ' + mb.tone + '이 사주에 깔려 있어요. 일간을 돕는 기운이 ' + chart.supportPct + '%로 ' + chart.strength + ' 쪽이에요.',
      '오행은 ' + ELEMENT_ORDER.map((e, i) => e + ' ' + chart.counts[i]).join(' · ') + '. ' + chart.strongest.join('·') + ' 기운이 가장 세고 ' + (chart.missing.length ? chart.missing.join('·') + ' 기운이 비어 있어요. ' : chart.weakest.join('·') + ' 기운이 약해요. ') + '그래서 ' + chart.needed + ' 기운을 보태는 쪽이 운을 열어요.',
      '사주에서 나온 실은 ' + sajuThread.name + ' — ' + sajuThread.meaning + '. ' + sajuThread.strength
    ];

    /* v4.4 — 무료 ②는 '왜 막혔는지'만 1~2줄. 정확한 달·장소·시기는 전부 잠금. 서하/연우 말투 분리(십신 10종 별도 원고). */
    const why44 = (v44 && v44.why && v44.why[god]) ? v44.why[god] : null;
    reading.nowPre = stop ? [state.guide === 'yeonwoo'
      ? '지금 이 자리는 한 번 막혔던 기운이 지나간 자리다. 상대의 문이 닫힌 건 그 계절의 흐름이었고, ' + honor + '의 계절은 아직 남아 있다.'
      : '지금 이 자리는 한 번 막혔던 기운이 지나간 자리예요. 상대의 문이 닫힌 건 그 계절의 흐름이었고, ' + honor + '의 계절은 아직 남아 있어요.'] : [];
    reading.nowSide = why44 ? why44.side : hint.side;
    reading.nowLine = why44 ? why44.line : hint.line;
    reading.halfLines = [
      { label: '상반기', text: t44 ? t44[gKey][0] : halfLine(months, 1, 6, catKey) },
      { label: '하반기', text: t44 ? t44[gKey][1] : halfLine(months, 7, 12, catKey) }
    ];
    const signIdx = pickIndex(LIB.SIGNS.length, seed, (i) => signFitsCat(i, catKey));
    reading.signLine = t44 ? t44[gKey][2] : LIB.SIGNS[signIdx];
    const trapA = pickIndex(LIB.TRAPS.length, seed >> 3, (i) => trapFitsCat(i, catKey));
    const trapB = pickIndex(LIB.TRAPS.length, trapA + 1, (i) => i !== trapA && trapFitsCat(i, catKey));
    reading.traps = [LIB.TRAPS[trapA], LIB.TRAPS[trapB]];
    reading.keywords2 = t44 ? t44.keys.slice(0, 2) : fateByType.kw.slice(0, 2);
    reading.keywords4 = fateByType.kw.concat([chart.iljiElement + ' 기운']);
    reading.v44 = v44;
    reading.t44 = t44;
    reading.gKey = gKey;
    const peakCount = Math.max.apply(null, chart.counts);
    const natIdx = chart.counts.filter((c) => c === peakCount).length > 1 ? 5 : chart.counts.indexOf(peakCount);
    reading.nature44 = (v44 && v44.nature) ? v44.nature[natIdx] : '';
    return reading;
  }

  /* ============================================================
   * 4.5 고민 6종별 화면 문구 — 카테고리 일치 검사(삼자 의결)
   *   돈·소비 고민에 '새 만남의 시기'가 튀어나오지 않게, 무료 미리보기·상품 유도·비교표까지 전부 분기한다.
   * ============================================================ */
  const CAT_VIEW = {
    contact: {
      portrait: 'next',
      shadeTitle: '실 끝에 서 있는 사람 — 아직 봉인 속',
      shadeCap: '봉인 — 본편에서 열려요',
      shadeHint: '“봉인이 풀리면, 실 끝에 서 있는 사람의 얼굴이 보여요.”',
      meetLabel: '만나는 자리',
      midCta: '선명한 얼굴 · 만나는 장소 열기',
      ctaNote: '실끝에 서 있는 사람 — 여덟 장의 풀이 · 인연 초상 1점 · 열두 달 월운 · 내 질문 1개',
      offerKicker: '실끝에 서 있는 사람',
      offerSub: '내 사주로 그려보는 다음 인연 — 몇 월에 문이 열리는지, 그 사람의 얼굴까지.',
      priceSide: '여덟 장 · 인연 초상 1점 · 열두 달 월운 · 내 질문 1개',
      includes: ['여덟 장 심층 풀이', '선명한 인연 초상 1점', '정확한 몇 월·몇 분기 타이밍', '12개월 전체 월운표', '만나는 장소·특징', '내 질문 1개 집중 풀이', '인쇄 · PDF 저장'],
      compare: [
        ['타고난 기운·성향, 지금 막힌 자리', '내 질문 하나 집중 풀이 — 언제, 어떤 말로 건넬지'],
        ['상·하반기 큰 흐름과 문 열리는 달', '12개월 월운표 — 도화 달 · 재물 달 · 조심할 달'],
        ['징조 하나와 함정 둘', '남들이 모르는 기질의 그늘 · 반복되는 운의 패턴'],
        ['실 끝의 사람 — 봉인된 초상', '선명한 인연 초상 1점 — 인상 · 성향 · 만나는 자리'],
        ['오행 균형과 오늘의 한 줄', '여덟 장 심층 풀이 · 다음 계절에 열리는 문']
      ],
      unlock: [
        '판이 바뀌는 정확한 달 — 12개월 월운표 (문이 열리는 달 · 조심할 달 · 재물 달)',
        '실 끝에 서 있는 사람의 선명한 초상 — 얼굴 · 인상 · 성향',
        '만나는 장소와 시기, 먼저 확인할 것',
        '돈 새는 구멍의 정체와 다음 목돈 자리',
        '내 질문 하나 집중 풀이 · 여덟 장 심층 풀이'
      ]
    },
    reunion: {
      portrait: 'next',
      shadeTitle: '다음 인연 — 아직 봉인 속',
      shadeCap: '봉인 — 본편에서 열려요',
      shadeHint: '“봉인이 풀리면, 다음 사람의 얼굴이 보여요.”',
      meetLabel: '새 인연을 만나는 자리',
      midCta: '선명한 얼굴 · 새 인연의 달 열기',
      ctaNote: '다음 인연 — 여덟 장의 풀이 · 인연 초상 1점 · 열두 달 월운 · 내 질문 1개',
      offerKicker: '다음 인연',
      offerSub: '끊긴 자리 다음에 오는 실 — 새 인연이 열리는 달과 그 사람의 얼굴까지.',
      priceSide: '여덟 장 · 다음 인연 초상 1점 · 열두 달 월운 · 내 질문 1개',
      includes: ['여덟 장 심층 풀이', '다음 인연 초상 1점', '새 인연이 열리는 달', '12개월 전체 월운표', '새 사람의 인상·성향', '내 질문 1개 집중 풀이', '인쇄 · PDF 저장'],
      compare: [
        ['타고난 기운·성향, 지금 막힌 자리', '내 질문 하나 집중 풀이 — 새 문은 어느 달에 열리는지'],
        ['상·하반기 큰 흐름과 문 열리는 달', '12개월 월운표 — 도화 달 · 재물 달 · 조심할 달'],
        ['징조 하나와 함정 둘', '남들이 모르는 기질의 그늘 · 반복되는 운의 패턴'],
        ['다음 사람 — 봉인된 초상', '선명한 인연 초상 1점 — 인상 · 성향 · 만나는 자리'],
        ['오행 균형과 오늘의 한 줄', '여덟 장 심층 풀이 · 다음 계절에 열리는 문']
      ],
      unlock: [
        '새 인연이 열리는 달 — 12개월 월운표 (문이 열리는 달 · 도화 달 · 재물 달)',
        '다음 인연의 선명한 초상 — 얼굴 · 인상 · 성향',
        '만나는 장소와 시기, 먼저 확인할 것',
        '끊긴 자리에서 기운이 돌아오는 달',
        '내 질문 하나 집중 풀이 · 여덟 장 심층 풀이'
      ]
    },
    marriage: {
      portrait: 'spouse',
      shadeTitle: '실 끝에 설 배우자 — 아직 봉인 속',
      shadeCap: '봉인 — 본편에서 열려요',
      shadeHint: '“봉인이 풀리면, 배우자 될 사람의 얼굴이 보여요.”',
      meetLabel: '배우자를 만나는 자리',
      midCta: '선명한 얼굴 · 배우자궁 열기',
      ctaNote: '실끝에 설 배우자 — 여덟 장의 풀이 · 배우자상 1점 · 열두 달 월운 · 내 질문 1개',
      offerKicker: '실끝에 설 배우자',
      offerSub: '내 사주로 그려보는 배우자상 — 배우자궁이 열리는 달과 그 사람의 얼굴까지.',
      priceSide: '여덟 장 · 배우자상 1점 · 열두 달 월운 · 내 질문 1개',
      includes: ['여덟 장 심층 풀이', '배우자상 선명한 초상 1점', '배우자궁이 열리는 달', '12개월 전체 월운표', '두 사람의 돈·갈등의 결', '내 질문 1개 집중 풀이', '인쇄 · PDF 저장'],
      compare: [
        ['타고난 기운·성향, 지금 막힌 자리', '내 질문 하나 집중 풀이 — 지금 사람과 평생의 문'],
        ['상·하반기 큰 흐름과 문 열리는 달', '12개월 월운표 — 도화 달 · 재물 달 · 조심할 달'],
        ['징조 하나와 함정 둘', '남들이 모르는 기질의 그늘 · 반복되는 운의 패턴'],
        ['배우자상 — 봉인된 초상', '선명한 배우자상 1점 — 인상 · 성향 · 만나는 시기'],
        ['오행 균형과 오늘의 한 줄', '여덟 장 심층 풀이 · 다음 계절에 열리는 문']
      ],
      unlock: [
        '배우자궁이 열리는 달 — 12개월 월운표 (문이 열리는 달 · 도화 달 · 조심할 달)',
        '결혼할 사람의 선명한 초상 — 얼굴 · 인상 · 성향',
        '만나는 시기와 먼저 확인할 것',
        '두 사람의 돈 관리와 갈등의 결',
        '내 질문 하나 집중 풀이 · 여덟 장 심층 풀이'
      ]
    },
    career: {
      portrait: 'benefactor',
      shadeTitle: '일을 여는 귀인 — 아직 봉인 속',
      shadeCap: '봉인 — 본편에서 열려요',
      shadeHint: '“봉인이 풀리면, 일을 여는 귀인의 얼굴이 보여요.”',
      meetLabel: '귀인을 만나는 자리',
      midCta: '선명한 얼굴 · 문서운 드는 달 열기',
      ctaNote: '갈림길 지도 — 여덟 장의 풀이 · 귀인 초상 1점 · 열두 달 월운 · 내 질문 1개',
      offerKicker: '이직·커리어 갈림길',
      offerSub: '내 사주로 그려보는 일의 갈림길 — 문서운이 드는 달, 나를 부르는 귀인, 그 얼굴까지.',
      priceSide: '여덟 장 · 귀인 초상 1점 · 열두 달 월운 · 내 질문 1개',
      includes: ['여덟 장 심층 풀이', '일을 여는 귀인 초상 1점', '이직·이동에 좋은 달', '12개월 전체 월운표', '문서운·계약 달', '내 질문 1개 집중 풀이', '인쇄 · PDF 저장'],
      compare: [
        ['타고난 기운·성향, 지금 막힌 자리', '내 질문 하나 집중 풀이 — 옮길 달, 지킬 달'],
        ['상·하반기 큰 흐름과 문 열리는 달', '12개월 월운표 — 문서 달 · 재물 달 · 조심할 달'],
        ['징조 하나와 함정 둘', '남들이 모르는 기질의 그늘 · 반복되는 운의 패턴'],
        ['일을 여는 귀인 — 봉인된 초상', '선명한 귀인 초상 1점 — 인상 · 성향 · 만나는 자리'],
        ['오행 균형과 오늘의 한 줄', '여덟 장 심층 풀이 · 다음 계절에 열리는 문']
      ],
      unlock: [
        '문서운이 드는 달 — 12개월 월운표 (문이 열리는 달 · 조심할 달 · 재물 달)',
        '일을 여는 귀인의 선명한 초상 — 얼굴 · 인상 · 성향',
        '이직·이동에 좋은 달과 지켜야 할 달',
        '연봉·계약에서 유리한 달',
        '내 질문 하나 집중 풀이 · 여덟 장 심층 풀이'
      ]
    },
    money: {
      portrait: 'benefactor',
      shadeTitle: '돈줄을 여는 귀인 — 아직 봉인 속',
      shadeCap: '봉인 — 본편에서 열려요',
      shadeHint: '“봉인이 풀리면, 돈줄을 여는 귀인의 얼굴이 보여요.”',
      meetLabel: '귀인을 만나는 자리',
      midCta: '선명한 얼굴 · 목돈 자리 열기',
      ctaNote: '돈줄의 자리 — 여덟 장의 풀이 · 귀인 초상 1점 · 열두 달 월운 · 내 질문 1개',
      offerKicker: '돈줄의 자리',
      offerSub: '내 사주로 그려보는 돈의 흐름 — 돈이 새는 구멍, 재물성이 드는 달, 돈줄을 여는 귀인까지.',
      priceSide: '여덟 장 · 귀인 초상 1점 · 열두 달 월운 · 내 질문 1개',
      includes: ['여덟 장 심층 풀이', '돈줄을 여는 귀인 초상 1점', '재물성이 드는 달', '12개월 전체 월운표', '돈 새는 구멍 막는 규칙', '내 질문 1개 집중 풀이', '인쇄 · PDF 저장'],
      compare: [
        ['타고난 기운·성향, 지금 새는 자리', '내 질문 하나 집중 풀이 — 새는 구멍을 막는 순서'],
        ['상·하반기 큰 흐름과 문 열리는 달', '12개월 월운표 — 재물 달 · 문서 달 · 조심할 달'],
        ['징조 하나와 함정 둘', '남들이 모르는 기질의 그늘 · 반복되는 운의 패턴'],
        ['돈줄을 여는 귀인 — 봉인된 초상', '선명한 귀인 초상 1점 — 인상 · 성향 · 만나는 자리'],
        ['오행 균형과 오늘의 한 줄', '여덟 장 심층 풀이 · 다음 계절에 열리는 문']
      ],
      unlock: [
        '재물성이 드는 달 — 12개월 월운표 (문이 열리는 달 · 조심할 달 · 재물 달)',
        '돈 새는 구멍의 정체와 막는 구체적인 규칙',
        '다음 목돈 자리 — 재물 달 · 문서 달',
        '돈줄을 여는 귀인의 선명한 초상 · 만나는 자리',
        '내 질문 하나 집중 풀이 · 여덟 장 심층 풀이'
      ]
    },
    family: {
      portrait: 'benefactor',
      shadeTitle: '곁의 귀인 — 아직 봉인 속',
      shadeCap: '봉인 — 본편에서 열려요',
      shadeHint: '“봉인이 풀리면, 곁의 귀인의 얼굴이 보여요.”',
      meetLabel: '귀인을 만나는 자리',
      midCta: '선명한 얼굴 · 귀인 만나는 달 열기',
      ctaNote: '귀인과 사람의 결 — 여덟 장의 풀이 · 귀인 초상 1점 · 열두 달 월운 · 내 질문 1개',
      offerKicker: '귀인과 사람의 결',
      offerSub: '내 사주로 읽는 곁의 사람 — 나를 밀어 주는 귀인, 기운을 빼는 사람, 그 얼굴까지.',
      priceSide: '여덟 장 · 귀인 초상 1점 · 열두 달 월운 · 내 질문 1개',
      includes: ['여덟 장 심층 풀이', '곁의 귀인 초상 1점', '귀인 만나는 달·자리', '12개월 전체 월운표', '피해야 할 사람의 결', '내 질문 1개 집중 풀이', '인쇄 · PDF 저장'],
      compare: [
        ['타고난 기운·성향, 지금 막힌 자리', '내 질문 하나 집중 풀이 — 누구에게 마음을 둘지'],
        ['상·하반기 큰 흐름과 문 열리는 달', '12개월 월운표 — 천을귀인 달 · 재물 달 · 조심할 달'],
        ['징조 하나와 함정 둘', '남들이 모르는 기질의 그늘 · 반복되는 운의 패턴'],
        ['곁의 귀인 — 봉인된 초상', '선명한 귀인 초상 1점 — 인상 · 성향 · 만나는 자리'],
        ['오행 균형과 오늘의 한 줄', '여덟 장 심층 풀이 · 다음 계절에 열리는 문']
      ],
      unlock: [
        '천을귀인이 드는 달 — 12개월 월운표 (문이 열리는 달 · 조심할 달 · 재물 달)',
        '곁의 귀인 선명한 초상 — 얼굴 · 인상 · 성향',
        '기운을 빼는 사람의 결과 피하는 법',
        '사람의 소개로 귀인이 들어오는 시기',
        '내 질문 하나 집중 풀이 · 여덟 장 심층 풀이'
      ]
    }
  };

  /* 8장 제목 — 고민에 따라 四·七장 이름을 맞춘다 */
  function chapterTitle(i, catKey) {
    if (i === 3) {
      if (catKey === 'money') return '유독 끌리는 사람 · 돈의 결';
      if (catKey === 'career') return '유독 끌리는 일의 결';
      if (catKey === 'family') return '유독 마음이 가는 사람의 결';
    }
    if (i === 6) {
      if (catKey === 'money' || catKey === 'career' || catKey === 'family') return '실 끝에 서 있는 귀인';
      if (catKey === 'marriage') return '실 끝에 설 배우자';
    }
    return LIB.CHAPTERS[i].title;
  }

  /* 징조·함정 — 고민에 맞지 않는 문장(연애 징조 등)은 뽑지 않는다 */
  function pickIndex(len, seed, ok) {
    const start = Math.abs(seed) % len;
    for (let k = 0; k < len; k++) { const i = (start + k) % len; if (!ok || ok(i)) return i; }
    return start;
  }
  function signFitsCat(i, catKey) {
    if (i === 2 || i === 5) return catKey === 'contact' || catKey === 'reunion' || catKey === 'marriage';
    return true;
  }
  function trapFitsCat(i, catKey) {
    if (i === 2) return catKey !== 'money' && catKey !== 'career';
    return true;
  }

  /* ============================================================
   * 5. 렌더 — 공통 조각
   * ============================================================ */
  function secHead(no, title, en) {
    const head = h('div', 'sec-head');
    head.appendChild(h('span', 'sec-no', no));
    head.appendChild(h('h2', 'sec-title', title));
    if (en) head.appendChild(h('span', 'sec-title-en', en));
    return head;
  }

  function renderPillars(reading) {
    const chart = reading.chart;
    const det = h('details', 'chart-fold');
    const sum = h('summary', null, '사주 원국 · 접어서 확인');
    det.appendChild(sum);
    const grid = h('div', 'pillar-grid');
    chart.pillars.forEach((p) => {
      const cell = h('div', 'pillar-cell');
      cell.appendChild(h('div', 'pillar-label', p.label));
      if (p.stem === null) {
        cell.appendChild(h('div', 'pillar-char', '—'));
        cell.appendChild(h('div', 'pillar-el', '시각 모름'));
      } else {
        cell.appendChild(h('div', 'pillar-char', STEM_HANJA[p.stem] + ' ' + BRANCHES[p.branch]));
        cell.appendChild(h('div', 'pillar-el', STEMS[p.stem] + BRANCHES[p.branch] + ' · ' + ELEMENT_ORDER[STEM_ELEMENT[p.stem]] + ELEMENT_ORDER[BRANCH_ELEMENT[p.branch]]));
      }
      grid.appendChild(cell);
    });
    det.appendChild(grid);
    const elRow = h('div', 'el-row');
    ELEMENT_ORDER.forEach((e, i) => { elRow.appendChild(h('span', 'el-tag', e + ' ' + chart.counts[i])); });
    elRow.appendChild(h('span', 'el-tag', '일간 ' + STEM_HANJA[chart.day.stem] + STEMS[chart.day.stem] + '(' + chart.dayEl + ')'));
    elRow.appendChild(h('span', 'el-tag', '월간 십신 ' + chart.mainGod));
    elRow.appendChild(h('span', 'el-tag', '강약 ' + chart.strength));
    det.appendChild(elRow);
    const note = h('div', 'chart-note', '일지 ' + BRANCHES[chart.day.branch] + josa(BRANCHES[chart.day.branch], '은', '는') + ' ' + chart.iljiElement + ' 기운이라 사주에서 나온 실은 ' + reading.sajuThread.name + '이에요.');
    det.appendChild(note);
    chart.warnings.forEach((w) => det.appendChild(h('p', 'chart-note', w)));
    return det;
  }

  function renderReviews(container) {
    const wrap = h('section', 'reviews');
    wrap.appendChild(secHead('緣', '남긴 이야기', 'REVIEWS'));
    const list = h('div', 'reviews-list');
    wrap.appendChild(list);
    const box = h('div', 'review-box');
    const ta = h('textarea');
    ta.maxLength = 300;
    ta.placeholder = '구매하신 분만 남길 수 있어요. 남긴 이야기는 확인 후에만 보여요.';
    ta.setAttribute('aria-label', '구매자 리뷰 작성');
    box.appendChild(ta);
    const act = h('div', 'review-actions');
    const btn = h('button', 'seal-line', '남기기');
    btn.type = 'button';
    const note = h('p', 'review-note', '실제 구매 후에만 남길 수 있어요.');
    act.appendChild(btn);
    act.appendChild(note);
    box.appendChild(act);
    const msg = h('p', 'review-msg', '');
    msg.hidden = true;
    box.appendChild(msg);
    wrap.appendChild(box);
    container.appendChild(wrap);

    btn.addEventListener('click', () => {
      // 외부 리뷰 폼 제출값은 DOM·파일 어디에도 저장·렌더하지 않는다.
      ta.value = '';
      msg.textContent = '고맙습니다. 확인 후에 공개돼요. 지금은 어디에도 저장하지 않아요.';
      msg.hidden = false;
    });

    fetch('reviews.json', { cache: 'no-store' }).then((res) => res.ok ? res.json() : []).then((listData) => {
      const arr = Array.isArray(listData) ? listData : [];
      if (!arr.length) {
        list.appendChild(h('p', 'reviews-empty', '아직 남긴 이야기가 없어요.'));
        return;
      }
      arr.forEach((rv) => {
        const item = h('div', 'review-item');
        const head = h('p', 'review-note', String(rv.nickname || '구매자') + ' · ' + String(rv.date || '') + (rv.rating ? ' · 별점 ' + String(rv.rating) : ''));
        item.appendChild(head);
        item.appendChild(h('p', null, String(rv.content || '')));
        list.appendChild(item);
      });
    }).catch(() => {
      list.appendChild(h('p', 'reviews-empty', '아직 남긴 이야기가 없어요.'));
    });
  }

  function guideStrip(reading) {
    const g = reading.guide;
    const strip = h('div', 'res-guide');
    const img = h('img', 'res-guide-img');
    img.src = g.img;
    img.alt = '안내자 ' + g.name;
    strip.appendChild(img);
    const copy = h('div', 'res-guide-copy');
    copy.appendChild(h('p', 'stage-dir', sd(g.candle)));
    const nm = h('p', 'res-guide-name');
    nm.appendChild(document.createTextNode(g.name + ' · '));
    const b = h('b', null, reading.name);
    nm.appendChild(b);
    copy.appendChild(nm);
    strip.appendChild(copy);
    return strip;
  }

  /* ============================================================
   * 6. 무료 결과 렌더
   * ============================================================ */
  function renderSelfHarmNotice(container, r) {
    if (!r.selfHarm) return;
    const box = h('aside', 'harm-notice');
    box.setAttribute('role', 'note');
    box.appendChild(h('p', 'harm-notice-k', '지금 많이 힘드신 것 같아요'));
    box.appendChild(h('p', 'harm-notice-t', '마음이 버거우면 자살예방 상담전화 109에서 24시간 이야기를 나눌 수 있어요. 위험한 순간에는 119 또는 가까운 응급실로 가 주세요.'));
    container.appendChild(box);
  }

  function ctaInline(label, id) {
    const b = h('button', 'fortune-cta', label);
    b.type = 'button';
    if (id) b.id = id;
    b.addEventListener('click', () => { goOffer(); });
    return b;
  }

  function renderElBars(container, chart) {
    const bars = [];
    const total = chart.counts.reduce((a, b) => a + b, 0) || 1;
    const wrap = h('div', 'el-bars');
    ELEMENT_ORDER.forEach((e, i) => {
      const pct = Math.round((chart.counts[i] / total) * 100);
      const row = h('div', 'el-bar-row');
      row.appendChild(h('span', 'el-bar-k', e));
      const track = h('div', 'el-bar-track');
      const fill = h('span', 'el-fill');
      fill.style.width = '0%';
      fill.dataset.pct = String(pct);
      track.appendChild(fill);
      row.appendChild(track);
      const note = chart.missing.indexOf(e) >= 0 ? ' · 없음' : (chart.strongest.indexOf(e) >= 0 ? ' · 최강' : '');
      row.appendChild(h('span', 'el-bar-v', pct + '%' + note));
      wrap.appendChild(row);
      bars.push(fill);
    });
    container.appendChild(wrap);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { bars.forEach((f) => { f.style.width = f.dataset.pct + '%'; }); });
    });
  }

  /* v4.4 — 무료·페이월의 인연 초상은 이미지를 한 픽셀도 보여 주지 않는다.
     한지 족자에 붉은 인장 封, 금실 리본으로 묶은 봉인 카드 (img 태그 0, 이미지 파일 참조 0). */
  function buildSealedPortrait(r, variant) {
    // v4.4 — 아틀라스(chatgpt) 'scrollArt' 템플릿: 한지 족자 + 封 봉랍 + 금실. 무료·페이월에는 이 조형만 있고 초상 이미지는 0.
    const gKey = state.guide === 'yeonwoo' ? 'yeonwoo' : 'seoha';
    const C44 = window.Sillu44Copy;
    const v44 = C44 && C44.voice ? C44.voice[gKey] : null;
    const fig = h('figure', 'seal-art-figure ' + (variant === 'offer' ? 'seal-art-offer' : 'seal-art-in'));
    const frame = h('div', 'seal-art-frame');
    const tpl = document.getElementById('scrollArt');
    if (tpl && tpl.content && tpl.content.firstElementChild) frame.appendChild(tpl.content.firstElementChild.cloneNode(true));
    fig.appendChild(frame);
    let capTxt;
    if (variant === 'offer') {
      const short = (LIB.TYPES[state.portraitType].short || '인연');
      capTxt = short + ' · 상징 초상 한 점 봉인 중';
    } else {
      capTxt = v44 ? v44.cap : '봉인된 인연의 초상은 본편에서 열려요.';
    }
    fig.appendChild(h('figcaption', 'seal-art-cap', capTxt));
    return fig;
  }

  function renderShade(r) {
    const cv = r.catView || CAT_VIEW.contact;
    const pf = h('div', 'portrait-wrap');
    pf.appendChild(buildSealedPortrait(r, 'result'));
    const keys = h('ul', 'portrait-keys');
    (r.keywords2 || []).forEach((k) => keys.appendChild(h('li', null, k)));
    pf.appendChild(keys);
    pf.appendChild(h('p', 'portrait-hint', cv.shadeHint + ' — ' + r.guide.name));
    return pf;
  }

  function renderResult() {
    const root = $('view-result');
    clear(root);
    const r = state.reading;
    const chart = r.chart;
    const cv = r.catView || CAT_VIEW.contact;
    const isSeoha = state.guide !== 'yeonwoo';
    const h44 = (r.v44 && r.v44.heads) ? r.v44.heads : null;
    const wrap = h('div', 'result-wrap');

    wrap.appendChild(guideStrip(r));
    if (r.stop) wrap.appendChild(h('p', 'stage-dir', sd(state.guide === 'seoha' ? LIB.STOP.guideLine : LIB.STOP.guideLineYeonwoo)));

    wrap.appendChild(h('p', 'punch-line', cleanText(r.punch)));
    renderSelfHarmNotice(wrap, r);
    wrap.appendChild(h('p', 'result-sub', r.stop ? LIB.STOP.sub : sd(r.guide.result.replace('{name}', r.honor))));
    if (!r.stop && r.q && r.q.q) wrap.appendChild(h('p', 'cta-note', '질문 · ' + r.q.q));

    const banner = h('div', 'fortune-banner');
    banner.appendChild(h('span', 'fb-k', flowYearKicker()));
    banner.appendChild(h('p', 'fb-v', r.timingLine));
    banner.appendChild(h('p', 'fb-note', flowYearNote()));
    wrap.appendChild(banner);

    wrap.appendChild(renderPillars(r));

    // ① 타고난 기운 & 핵심 성향 + 오행 균형 바
    const s1 = h('section', 'mini-sec'); s1.setAttribute('data-reveal', '');
    s1.appendChild(secHead('一', h44 ? h44[0] : '타고난 기운 & 핵심 성향', 'NATURE'));
    const b1 = h('div', 'fortune-body');
    if (r.nature44) b1.appendChild(h('p', 'nature44', cleanText(r.nature44)));
    r.natureLines.forEach((t) => b1.appendChild(h('p', null, cleanText(t))));
    const th = h('div', 'thread-block');
    const swRow = h('div', 'thread-swatch-row');
    const sw = h('span', 'thread-swatch'); sw.style.backgroundColor = r.sajuThread.hex;
    swRow.appendChild(sw);
    swRow.appendChild(h('span', 'thread-name', r.sajuThread.name + ' · ' + r.sajuThread.hanja + ' ' + r.sajuThread.meaning));
    th.appendChild(swRow);
    th.appendChild(h('p', 'thread-line-txt', '“' + r.sajuThread.line + '”'));
    th.appendChild(h('p', 'thread-meta', '일지 ' + chartBranch(chart) + ' · ' + r.sajuThread.branches + ' · 만남의 결: ' + r.sajuThread.meet));
    if (r.pickedThread && r.pickedThread.key !== r.sajuThread.key) {
      const prow = h('div', 'thread-swatch-row');
      const psw = h('span', 'thread-swatch'); psw.style.backgroundColor = r.pickedThread.hex;
      prow.appendChild(psw);
      prow.appendChild(h('span', 'thread-meta', '뽑은 실 — ' + r.pickedThread.name + ' · ' + r.pickedThread.flagLine));
      th.appendChild(prow);
    }
    b1.appendChild(th);
    s1.appendChild(b1);
    const bal = h('div', 'bal-block');
    renderElBars(bal, chart);
    bal.appendChild(h('p', 'el-note', (chart.missing.length ? '비어 있는 기운은 ' + chart.missing.join('·') + ', ' : '가장 약한 기운은 ' + chart.weakest.join('·') + ', ') + chart.needed + ' 기운을 보태는 쪽이 운을 열어요.'));
    s1.appendChild(bal);
    wrap.appendChild(s1);

    // ② 지금 왜 막혔는지 — 1~2줄만
    const s2 = h('section', 'mini-sec'); s2.setAttribute('data-reveal', '');
    s2.appendChild(secHead('二', h44 ? h44[1] : '지금 실이 걸린 자리', 'NOW'));
    const b2 = h('div', 'fortune-body');
    (r.nowPre || []).forEach((t) => b2.appendChild(h('p', null, cleanText(t))));
    b2.appendChild(h('p', 'now-side', cleanText(r.nowSide)));
    b2.appendChild(h('p', null, cleanText(r.nowLine)));
    s2.appendChild(b2);
    wrap.appendChild(s2);

    // ③ 상반기·하반기 큰 흐름 — 정확한 달 숫자는 본편에만
    const s3 = h('section', 'mini-sec'); s3.setAttribute('data-reveal', '');
    s3.appendChild(secHead('三', h44 ? h44[2] : '올해 실이 흐르는 모양', 'FLOW'));
    const b3 = h('div', 'half-grid');
    r.halfLines.forEach((hl) => {
      const box = h('div', 'half-box');
      box.appendChild(h('p', 'half-k', hl.label));
      box.appendChild(h('p', 'half-v', cleanText(hl.text)));
      b3.appendChild(box);
    });
    s3.appendChild(b3);
    s3.appendChild(h('p', 'half-note', isSeoha ? '정확한 때는 본편 월운표에서 펼쳐요.' : '정확한 때는 본편 월운표에서 펼친다.'));
    s3.appendChild(ctaInline('판 바뀌는 정확한 달 보기 — 12개월 월운표', 'midCta1'));
    wrap.appendChild(s3);

    // ④ 다가오는 징조 — 1줄 티저. 함정 2가지는 봉인 (본문 0글자, 탭하면 페이월)
    const s4 = h('section', 'mini-sec'); s4.setAttribute('data-reveal', '');
    s4.appendChild(secHead('四', h44 ? h44[3] : '다가오는 징조 · 피해야 할 함정', 'SIGN'));
    const b4 = h('div', 'fortune-body');
    b4.appendChild(h('p', 'sign-line', '징조 — ' + cleanText(r.signLine)));
    const trapLock = h('button', 'trap-lock');
    trapLock.type = 'button';
    trapLock.id = 'trapLock';
    trapLock.setAttribute('aria-label', '피해야 할 함정 2가지 — 봉인됨, 본편에서 공개. 탭하면 잠금 풀러 가요');
    trapLock.appendChild(h('span', 'trap-lock-seal', '封'));
    const trapCopy = h('span', 'trap-lock-copy');
    trapCopy.appendChild(h('b', 'trap-lock-title', '피해야 할 함정 2가지 — 봉인됨'));
    trapCopy.appendChild(h('small', 'trap-lock-sub', '본편에서 공개'));
    trapLock.appendChild(trapCopy);
    trapLock.appendChild(h('span', 'trap-lock-go', '잠금 풀기 →'));
    trapLock.addEventListener('click', () => { goOffer(); });
    b4.appendChild(trapLock);
    s4.appendChild(b4);
    wrap.appendChild(s4);

    // ⑤ 인연 초상 — 완전 봉인 카드 + 키워드 2개 (이미지 픽셀 0)
    const s5 = h('section', 'mini-sec'); s5.setAttribute('data-reveal', '');
    s5.appendChild(secHead('五', h44 ? h44[4] : cv.shadeTitle, 'SHADE'));
    s5.appendChild(renderShade(r));
    s5.appendChild(ctaInline(cv.midCta, 'midCta2'));
    wrap.appendChild(s5);

    // 8장 목차 잠금
    const toc = h('section'); toc.setAttribute('data-reveal', '');
    toc.appendChild(secHead('八', '여덟 장의 풀이', 'CONTENTS'));
    const ol = h('ol', 'toc-list');
    LIB.CHAPTERS.forEach((ch, idx) => {
      const li = h('li', 'toc-item');
      const btn = h('button', 'toc-btn');
      btn.type = 'button';
      btn.appendChild(h('span', 'toc-no', ch.no));
      btn.appendChild(h('span', 'toc-title', chapterTitle(idx, r.catKey)));
      btn.appendChild(h('span', 'toc-lock', '잠김'));
      btn.addEventListener('click', () => { goOffer(); });
      li.appendChild(btn);
      ol.appendChild(li);
    });
    toc.appendChild(ol);
    wrap.appendChild(toc);

    // 잠금 해제에서 열리는 것 + 오픈 특가 + CTA
    const lock = h('section', 'unlock-teaser'); lock.setAttribute('data-reveal', '');
    lock.appendChild(secHead('鑰', '잠금 해제에서 열리는 것', 'UNLOCK'));
    const ulk = h('ul', 'unlock-list');
    cv.unlock.forEach((x) => {
      const li = h('li');
      li.appendChild(h('span', 'unlock-mark', '✦'));
      li.appendChild(document.createTextNode(x));
      ulk.appendChild(li);
    });
    lock.appendChild(ulk);

    // 오픈 특가 배너 — 잠금 해제 CTA 직전 (고정 마감 · 마감 후 자동 숨김)
    lock.appendChild(buildTimesale('result'));

    const cta = h('div', 'cta-block');
    const cbtn = h('button', 'seal-btn seal-big');
    appendWonNoBreak(cbtn, '안개 걷기 · ' + formatWon(currentPrice()) + '원');
    cbtn.setAttribute('data-price-label', '안개 걷기 · {price}원');
    cbtn.type = 'button';
    cbtn.id = 'goOfferBtn';
    cbtn.addEventListener('click', () => { goOffer(); });
    cta.appendChild(cbtn);
    cta.appendChild(h('p', 'cta-note', cv.ctaNote));
    const row = h('div', 'cta-row');
    const shareBtn = h('button', 'seal-line', '이야기 카드 저장 (1080×1920)');
    shareBtn.type = 'button';
    shareBtn.id = 'shareBtn';
    shareBtn.addEventListener('click', () => { makeShareCard(r); });
    const againBtn = h('button', 'seal-line', '처음으로');
    againBtn.type = 'button';
    againBtn.addEventListener('click', () => { location.hash = ''; resetToDoor(); });
    row.appendChild(shareBtn);
    row.appendChild(againBtn);
    cta.appendChild(row);
    lock.appendChild(cta);
    wrap.appendChild(lock);

    // 리뷰
    renderReviews(wrap);

    root.appendChild(wrap);
    refreshTimesale();
    initReveal(wrap);
  }
  function chartBranch(chart) { return BRANCHES[chart.day.branch] + '(' + BRANCH_ANIMAL[chart.day.branch] + ')'; }

  /* ============================================================
   * 7. 페이월 · 결제 시트 (페이앱 REST 연동 — 서버 /api/payapp/*)
   * ------------------------------------------------------------
   * · 결제 금액은 서버가 priceAt(Date.now())로만 정한다. 프런트는 금액을 보내지 않는다.
   * · 시크릿 키(linkkey·linkval·requestkey)는 서버(Cloudflare Pages 환경변수)에만 있다. 여기에 두지 않는다.
   * · 개인판매자 기간: 신용·체크카드 · 네이버페이 2종. 사업자 전환 후 businessSellerEnabled = true → 4종 복원.
   * · livePaymentEnabled: 실결제 스위치. false(기본)면 서버를 부르지 않고 체험 안내만 띄운다.
   * ============================================================ */
  const livePaymentEnabled = true;      // ← 2027-01-01 실결제 오픈 (오너 명시 승인 · 개인판매자 카드·네이버페이)
  const businessSellerEnabled = false; // ← 2027-01-04 개인사업자 전환 후 true (카카오페이·토스페이 복원)

  const PAY_METHODS_PERSONAL = [
    { key: 'card', label: '신용·체크카드', sub: '카드 결제' },
    { key: 'naverpay', label: '네이버페이', sub: '간편결제' }
  ];
  const PAY_METHODS_BUSINESS = [
    { key: 'kakaopay', label: '카카오페이', sub: '간편결제' },
    { key: 'tosspay', label: '토스페이', sub: '간편결제' }
  ];
  // 사업자 전환 시 기존 순서 그대로: 카카오페이 → 토스페이 → 네이버페이 → 신용·체크카드
  const PAY_METHODS = businessSellerEnabled
    ? [PAY_METHODS_BUSINESS[0], PAY_METHODS_BUSINESS[1], PAY_METHODS_PERSONAL[1], PAY_METHODS_PERSONAL[0]]
    : PAY_METHODS_PERSONAL;

  const PAY = {
    apiBase: '/api/payapp',
    pollDelayMs: 2000, // 복귀 후 상태 확인 간격
    pollMax: 5         // 최대 확인 횟수 (2초 × 5 = 10초)
  };
  const PAY_ORDER_RE = /^SLY-\d{8}-[A-Z0-9]{6}$/;

  // 초상 원본 전환 지점 — 체험판은 'trial'(무료 체험 버튼으로 열람), 정식 오픈은 'server'.
  // 'server'로 바꾸면 선명한 원본은 /api/portrait(서버 승인 확인)를 거쳐서만 URL을 받는다.
  const FATE_IMG_SOURCE = 'trial';
  function resolvePortraitUrl(r, clear) {
    // v4.4 — 무료(clear=false)는 초상 이미지를 전혀 참조하지 않는다 (봉인 카드로 대신).
    // 선명한 원본은 clear(유료·체험 리포트)에서만 보여 준다.
    if (!clear) return null;
    if (FATE_IMG_SOURCE === 'server') return null;
    return 'assets/' + r.fateBase + '.png';
  }
  function loadServerPortrait(img, r) {
    const orderId = state.orderId || new URLSearchParams(location.search).get('orderId') || '';
    fetch('/api/portrait?orderId=' + encodeURIComponent(orderId) + '&type=' + encodeURIComponent(state.portraitType))
      .then((res) => res.json())
      .then((data) => { if (data && data.ok && data.url) img.src = data.url; })
      .catch(() => {});
  }

  function makeOrderId() {
    const d = new Date();
    const ymd = '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    return 'SLY-' + ymd + '-' + rand;
  }

  function normalizePhoneInput(raw) {
    const digits = String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
    return /^01[016789]\d{7,8}$/.test(digits) ? digits : '';
  }

  function isPayappUrl(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && /(^|\.)payapp\.kr$/.test(u.hostname);
    } catch (e) { return false; }
  }

  function payErrorText(code) {
    switch (String(code || '')) {
      case 'server_not_configured': return '결제 서버가 아직 준비 중이에요. 잠시 뒤 다시 시도해 주세요.';
      case 'invalid_phone': return '휴대폰 번호를 다시 확인해 주세요. (예: 01012345678)';
      case 'unsupported_method': return '지금은 이용할 수 없는 결제 수단이에요. 다른 수단을 골라 주세요.';
      case 'already_paid': return '이미 결제가 끝난 주문이에요. 새로고침해 주세요.';
      case 'order_in_progress': return '결제창이 이미 열려 있어요. 잠시 뒤 다시 시도해 주세요.';
      case 'order_exists': return '이전 주문이 남아 있어요. 잠시 뒤 다시 시도해 주세요.';
      default: return '결제창을 열지 못했어요. 잠시 뒤 다시 시도하거나 무료 체험으로 열어볼 수 있어요.';
    }
  }

  /* 결제 요청: POST /api/payapp/request {orderId, phone, method} → 응답 payurl 로 이동 */
  function startPayappPayment(methodKey, phone, noticeEl) {
    const selected = PAY_METHODS.filter((x) => x.key === methodKey)[0];
    if (!livePaymentEnabled) {
      noticeEl.textContent = '정식 오픈 준비 중이에요. 지금은 무료 체험으로 여덟 장을 모두 열어볼 수 있어요.';
      noticeEl.hidden = false;
      return;
    }
    if (!selected) {
      noticeEl.textContent = '결제 수단을 다시 골라 주세요.';
      noticeEl.hidden = false;
      return;
    }
    const orderId = makeOrderId();
    noticeEl.textContent = '결제창으로 이동하고 있어요…';
    noticeEl.hidden = false;
    fetch(PAY.apiBase + '/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ orderId: orderId, phone: phone, method: methodKey })
    })
      .then((res) => res.json().catch(() => null).then((data) => ({ ok: res.ok, data: data || {} })))
      .then((r) => {
        if (r.ok && r.data.ok === true && r.data.payurl && isPayappUrl(r.data.payurl)) {
          location.href = r.data.payurl;
          return;
        }
        noticeEl.textContent = payErrorText(r.data.error);
        noticeEl.hidden = false;
      })
      .catch(() => {
        noticeEl.textContent = '결제 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
        noticeEl.hidden = false;
      });
  }

  /* 복귀 배너 — 결제 확인 중/실패 안내 (표시에는 주문번호만 쓴다) */
  function setPayReturnBanner(text, kind, orderId) {
    let box = document.getElementById('payReturn');
    if (!box) {
      box = h('div', 'pay-return');
      box.id = 'payReturn';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    clear(box);
    box.className = 'pay-return' + (kind ? ' is-' + kind : '');
    box.appendChild(h('p', 'pay-return-txt', text));
    if (orderId) box.appendChild(h('p', 'pay-return-oid', '주문번호 ' + orderId));
  }
  function removePayReturnBanner() {
    const box = document.getElementById('payReturn');
    if (box && box.parentNode) box.parentNode.removeChild(box);
  }
  function cleanPaidQuery() {
    try {
      const u = new URL(location.href);
      u.searchParams.delete('paid');
      const q = u.searchParams.toString();
      history.replaceState(null, '', u.pathname + (q ? '?' + q : '') + u.hash);
    } catch (e) { /* 무시 */ }
  }

  /* 결제 복귀: ?paid=<orderId> — GET /api/payapp/status 가 paid:true 일 때만 잠금을 연다.
     페이앱 웹훅이 아직 도착하지 않았을 수 있어 2초 간격으로 최대 5번만 다시 묻는다. */
  function handlePaymentReturn() {
    const sp = new URLSearchParams(location.search);
    const orderId = sp.get('paid') || '';
    if (!orderId) return;
    if (!PAY_ORDER_RE.test(orderId)) { cleanPaidQuery(); return; }
    const sess = loadSession();
    if (sess) restoreSession(sess);
    setPayReturnBanner('결제를 확인하고 있어요…', 'wait', orderId);
    let tries = 0;
    const ask = () => {
      tries += 1;
      fetch(PAY.apiBase + '/status?orderId=' + encodeURIComponent(orderId), { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => res.json().catch(() => null).then((data) => ({ ok: res.ok, data: data || {} })))
        .then((r) => {
          const d = r.data;
          if (r.ok && d.ok === true && d.paid === true) {
            removePayReturnBanner();
            cleanPaidQuery();
            state.unlocked = true;
            state.unlockedBy = 'paid';
            if (state.reading) showReport();
            else setPayReturnBanner('결제가 확인되었어요. 사주 정보를 다시 입력하면 리포트가 열려요.', 'ok');
            return;
          }
          if (d.error === 'server_not_configured') {
            setPayReturnBanner('결제 확인 서버가 아직 준비되지 않았어요. 잠시 뒤 새로고침해 주세요.', 'fail', orderId);
            return;
          }
          if (d.error === 'invalid_order_id' || d.error === 'order_not_found') {
            setPayReturnBanner('주문 정보를 찾지 못했어요. 고객문의로 주문번호를 알려 주세요.', 'fail', orderId);
            return;
          }
          const st = String(d.status || '');
          if (r.ok && d.ok === true && (st === 'CANCELED' || st === 'REFUNDED')) {
            setPayReturnBanner('결제가 진행되지 않았어요. 다시 시도하거나 고객문의로 주문번호를 알려 주세요.', 'fail', orderId);
            return;
          }
          if (tries >= PAY.pollMax) {
            setPayReturnBanner('결제가 아직 확인되지 않았어요. 잠시 뒤 새로고침하거나 고객문의로 주문번호를 알려 주세요.', 'fail', orderId);
            return;
          }
          setTimeout(ask, PAY.pollDelayMs);
        })
        .catch(() => {
          if (tries >= PAY.pollMax) {
            setPayReturnBanner('결제 확인에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요.', 'fail', orderId);
            return;
          }
          setTimeout(ask, PAY.pollDelayMs);
        });
    };
    ask();
  }

  function goOffer() {
    showView('offer');
    renderOffer();
  }

  function renderOffer() {
    const root = $('view-offer');
    clear(root);
    const r = state.reading;
    const cv = r.catView || CAT_VIEW.contact;
    const g = r.guide;
    const wrap = h('div', 'offer-wrap');

    // ① 봉인된 초상이 먼저 — 무료·페이월은 초상 이미지를 한 픽셀도 보여 주지 않는다 (v4.4)
    const peekBox = h('div', 'offer-peek');
    peekBox.appendChild(buildSealedPortrait(r, 'offer'));
    peekBox.appendChild(h('p', 'offer-cut-line', sd(g.cutLine || '봉인은 여기까지예요. 풀면 본편에서 열려요.')));
    wrap.appendChild(peekBox);

    wrap.appendChild(h('p', 'offer-kicker', r.stop ? '다음 인연' : cv.offerKicker));
    wrap.appendChild(h('h2', 'offer-title', r.stop ? (state.guide === 'seoha' ? '안개를 걷어요 — 다음 인연' : '안개를 걷는다 — 다음 인연') : sd(g.offerTitle || '안개를 걷어요')));
    wrap.appendChild(h('p', 'offer-sub', r.stop ? LIB.STOP.sub : cv.offerSub));
    wrap.appendChild(h('p', 'offer-guide-line', sd(g.offer)));

    wrap.appendChild(secHead('一', '누구의 얼굴을 먼저 열까요', 'CHOICE'));
    const tg = h('div', 'type-grid');
    LIB.TYPE_ORDER.forEach((tk) => {
      const t = LIB.TYPES[tk];
      const btn = h('button', 'type-btn' + (state.portraitType === tk ? ' is-on' : ''));
      btn.type = 'button';
      btn.appendChild(h('small', null, '초상 ' + (LIB.TYPE_ORDER.indexOf(tk) + 1)));
      btn.appendChild(document.createTextNode(t.label));
      btn.addEventListener('click', () => {
        state.portraitType = tk;
        state.reading = buildReading(state.chart);
        saveSession();
        renderOffer();
      });
      tg.appendChild(btn);
    });
    wrap.appendChild(tg);
    wrap.appendChild(h('p', 'type-note', '고른 초상 1점이 결제 직후 바로 열려요. 사주 기운으로 그린 상징 초상이에요.'));

    // ② 8장 비교표 — 무료에서 읽은 것 / 본편에서 더 열리는 것
    wrap.appendChild(secHead('二', '무료에서 읽은 것 · 본편에서 더 열리는 것', 'COMPARE'));
    const tbl = h('div', 'compare-table');
    const head = h('div', 'cmp-row cmp-head');
    head.appendChild(h('span', 'cmp-cell cmp-l', '무료에서 읽은 것'));
    head.appendChild(h('span', 'cmp-cell cmp-r', '본편에서 더 열리는 것'));
    tbl.appendChild(head);
    cv.compare.forEach((row) => {
      const tr = h('div', 'cmp-row');
      tr.appendChild(h('span', 'cmp-cell cmp-l', row[0]));
      tr.appendChild(h('span', 'cmp-cell cmp-r', row[1]));
      tbl.appendChild(tr);
    });
    wrap.appendChild(tbl);

    // ③ 오픈 특가 배너 (고정 마감 · showCountdown 토글)
    wrap.appendChild(buildTimesale('offer'));

    // ④ 가격
    const priceRow = h('div', 'price-row');
    const priceNow = h('span', 'price', formatWon(currentPrice()));
    priceNow.setAttribute('data-price-now', '1');
    priceRow.appendChild(priceNow);
    priceRow.appendChild(h('span', 'price-unit', '원'));
    priceRow.appendChild(h('span', 'price-side', r.stop ? '여덟 장 · 다음 인연 초상 1점 · 열두 달 월운 · 내 질문 1개' : cv.priceSide));
    wrap.appendChild(priceRow);

    const inc = h('ul', 'includes');
    cv.includes.forEach((x) => inc.appendChild(h('li', null, x)));
    wrap.appendChild(inc);

    // ⑤ 결제 수단 — 개인판매자 기간에는 신용·체크카드 · 네이버페이 2종 (사업자 전환 플래그로 4종 복원)
    wrap.appendChild(h('h3', 'pay-title', '결제 수단'));
    const pg = h('div', 'pay-grid');
    PAY_METHODS.forEach((m) => {
      const btn = h('button', 'pay-btn' + (state.payMethod === m.key ? ' is-on' : ''));
      btn.type = 'button';
      btn.dataset.pay = m.key;
      btn.appendChild(document.createTextNode(m.label));
      btn.appendChild(h('small', null, m.sub));
      btn.addEventListener('click', () => {
        state.payMethod = m.key;
        renderOffer();
      });
      pg.appendChild(btn);
    });
    wrap.appendChild(pg);
    const methodLabelList = PAY_METHODS.map((x) => x.label).join(' · ');

    // ⑤-b 구매자 휴대폰 번호 + 수집·이용 동의 — 페이앱 recvphone 은 필수값 (smsuse=n 이라 문자는 가지 않는다)
    //      실결제(livePaymentEnabled)를 켰을 때만 보이고, 저장 전에 필수 검증한다. 체험 단계에서는 숨긴다.
    let phoneInput = null;
    if (livePaymentEnabled) {
      const contact = h('div', 'pay-contact');
      const pl = h('label', 'pay-contact-label', '휴대폰 번호');
      pl.setAttribute('for', 'payPhone');
      contact.appendChild(pl);
      phoneInput = h('input', 'pay-phone-input');
      phoneInput.type = 'tel';
      phoneInput.id = 'payPhone';
      phoneInput.name = 'payPhone';
      phoneInput.inputMode = 'numeric';
      phoneInput.autocomplete = 'tel';
      phoneInput.placeholder = '01012345678';
      phoneInput.maxLength = 13;
      phoneInput.value = state.payPhone || '';
      phoneInput.addEventListener('input', () => { state.payPhone = phoneInput.value; });
      contact.appendChild(phoneInput);
      contact.appendChild(h('p', 'pay-contact-hint', '결제 확인과 주문 안내에만 쓰고, 결제 안내 문자는 보내지 않아요.'));

      const agree = h('label', 'pay-consent');
      agree.setAttribute('for', 'payConsent');
      const chk = h('input');
      chk.type = 'checkbox';
      chk.id = 'payConsent';
      chk.checked = state.payConsent === true;
      chk.addEventListener('change', () => { state.payConsent = chk.checked; });
      agree.appendChild(chk);
      agree.appendChild(h('span', null, '결제 승인·주문 확인을 위해 휴대폰 번호를 수집·이용하는 데 동의해요.'));
      contact.appendChild(agree);

      const ppBtn = h('button', 'pay-privacy-link', '개인정보처리방침 보기');
      ppBtn.type = 'button';
      ppBtn.addEventListener('click', () => openModal('privacy'));
      contact.appendChild(ppBtn);
      wrap.appendChild(contact);
    }

    const payNote = h('p', 'pay-note', livePaymentEnabled
      ? '결제 수단을 고르고 휴대폰 번호 입력과 동의에 체크하면 결제창이 열려요.'
      : '정식 오픈 준비 중이에요. 지금은 무료 체험으로 여덟 장을 모두 열어볼 수 있어요.');
    payNote.id = 'payNote';
    wrap.appendChild(payNote);

    // ⑥ CTA — 고른 수단에 따라 문구가 바뀐다
    const sel = state.payMethod ? PAY_METHODS.filter((x) => x.key === state.payMethod)[0] : null;
    const payBtnLabel = sel ? (sel.label + '로 ' + formatWon(currentPrice()) + '원 결제하기') : '결제 수단을 골라 주세요';
    const payBtnTpl = sel ? (sel.label + '로 {price}원 결제하기') : '결제 수단을 골라 주세요';

    const trial = h('div', 'trial-block');
    const payBtn = h('button', 'seal-btn seal-big pay-main-btn' + (sel ? '' : ' is-waiting'));
    appendWonNoBreak(payBtn, payBtnLabel);
    payBtn.setAttribute('data-price-label', payBtnTpl);
    payBtn.type = 'button';
    payBtn.id = 'payBtn';
    payBtn.addEventListener('click', () => {
      if (!state.payMethod) {
        payNote.textContent = '결제 수단을 먼저 골라 주세요. ' + methodLabelList + ' 중 하나를 고르면 아래 버튼이 바뀌어요.';
        payNote.hidden = false;
        return;
      }
      if (!livePaymentEnabled) {
        startPayappPayment(state.payMethod, '', payNote);
        return;
      }
      const phone = normalizePhoneInput(state.payPhone);
      if (!phone) {
        payNote.textContent = '휴대폰 번호를 정확히 입력해 주세요. (예: 01012345678)';
        payNote.hidden = false;
        if (phoneInput) phoneInput.focus();
        return;
      }
      if (state.payConsent !== true) {
        payNote.textContent = '휴대폰 번호 수집·이용에 동의해 주셔야 결제를 진행할 수 있어요.';
        payNote.hidden = false;
        return;
      }
      startPayappPayment(state.payMethod, phone, payNote);
    });
    trial.appendChild(payBtn);
    trial.appendChild(h('p', 'refund-line', '결과가 열리지 않으면 전액 환불해 드려요.'));

    if (!livePaymentEnabled) {
      const trialBtn = h('button', 'seal-line trial-btn', '고른 초상과 여덟 장 무료로 보기');
      trialBtn.type = 'button';
      trialBtn.id = 'trialBtn';
      trialBtn.addEventListener('click', () => {
        state.unlocked = true;
        state.unlockedBy = 'trial';
        showReport();
      });
      trial.appendChild(trialBtn);
      trial.appendChild(h('p', 'trial-note', '체험 중에는 결제되지 않아요.'));
    } else {
      trial.appendChild(h('p', 'trial-note', '결제가 확인되면 이 화면에서 바로 여덟 장이 열려요.'));
    }
    const back = h('button', 'seal-line', '무료 결과로 돌아가기');
    back.type = 'button';
    back.addEventListener('click', () => { showView('result'); });
    trial.appendChild(back);
    wrap.appendChild(trial);

    root.appendChild(wrap);
    refreshTimesale();
  }

  /* ============================================================
   * 8. 유료 리포트 렌더 (체험 열람 포함)
   * ============================================================ */
  function showReport() {
    showView('report');
    renderReport();
  }

  function chapterEl(no, title) {
    const ch = h('section', 'chapter');
    const cap = h('h3', 'ch-cap');
    cap.appendChild(h('span', 'ch-no', no));
    cap.appendChild(h('span', 'ch-title', title));
    ch.appendChild(cap);
    return ch;
  }
  function para(parent, text) { parent.appendChild(h('p', null, cleanText(text))); }
  function dirPara(parent, text) { parent.appendChild(h('p', 'ch-dir', cleanText(sd(text)))); }

  function renderPortraitBlock(r, clearImg) {
    const box = h('div', 'reveal-portrait');
    const frame = h('div', 'portrait-frame');
    const img = h('img');
    const purl = resolvePortraitUrl(r, clearImg);
    if (purl) img.src = purl; else loadServerPortrait(img, r);
    img.alt = (clearImg ? '실 끝에 서 있는 ' : '안개 속 ') + LIB.TYPES[state.portraitType].label + ' 상징 초상';
    frame.appendChild(img);
    box.appendChild(frame);
    const nm = h('p', 'reveal-name', LIB.TYPES[state.portraitType].label + ' — ' + r.fateByType.kw.join(' · '));
    box.appendChild(nm);
    const cap = h('p', 'reveal-cap', '사주 기운으로 그린 상징 초상이에요. 실제 인물의 얼굴과 무관해요.');
    box.appendChild(cap);
    return box;
  }

  function renderReport() {
    const root = $('view-report');
    clear(root);
    const r = state.reading;
    const chart = r.chart;
    const wrap = h('div', 'report-wrap');

    wrap.appendChild(h('p', 'report-kicker', '실루연 · 달실당' + (state.unlockedBy === 'trial' ? ' · 체험 열람' : '')));
    wrap.appendChild(h('h2', 'report-title', r.stop ? '실끝에 서 있는 사람 — 다음 인연' : (r.catView ? r.catView.offerKicker : '실끝에 서 있는 사람')));
    wrap.appendChild(h('p', 'report-who', r.honor + ' · ' + chart.solar.y + '.' + chart.solar.m + '.' + chart.solar.d + ' · ' + chart.day.ganzhi + '일주 · ' + chart.strength + (chart.cheon ? ' · 천을귀인' : '') + (chart.dohwa ? ' · 도화' : '')));
    wrap.appendChild(h('p', 'report-intro', sd(r.guide.report)));
    renderSelfHarmNotice(wrap, r);

    // 즉시 보상: 선명한 초상 1점을 맨 위에 먼저 공개
    wrap.appendChild(renderPortraitBlock(r, true));

    const chapters = r.stop ? buildStopReport(r, chart) : buildPaidReport(r, chart);
    chapters.forEach((c) => wrap.appendChild(c));

    // 내 질문 1개 집중 풀이 (일반 모드)
    if (!r.stop && r.q) {
      const qf = h('section', 'question-focus');
      qf.appendChild(h('h3', 'ch-cap'));
      const capEl = qf.firstChild;
      capEl.appendChild(h('span', 'ch-no', '問'));
      capEl.appendChild(h('span', 'ch-title', '내 질문 하나 집중 풀이'));
      qf.appendChild(h('p', 'qf-q', '“' + (r.q.q || r.cat.name) + '”'));
      const rows = [
        ['운의 판단', r.q.j],
        ['취할 것', r.q.a],
        ['피할 것', r.q.n],
        ['이번 달', r.tempo.window + '. ' + r.tempo.do],
        ['조심', r.tempo.dont]
      ];
      rows.forEach((rw) => {
        const row = h('div', 'qf-row');
        row.appendChild(h('span', 'qf-k', rw[0]));
        row.appendChild(h('p', 'qf-v', cleanText(rw[1])));
        qf.appendChild(row);
      });
      wrap.appendChild(qf);
    }

    const actions = h('div', 'report-actions');
    const printBtn = h('button', 'seal-btn', '인쇄 · PDF로 저장');
    printBtn.type = 'button';
    printBtn.id = 'printBtn';
    printBtn.addEventListener('click', () => { window.print(); });
    actions.appendChild(printBtn);
    const shareBtn = h('button', 'seal-line', '이야기 카드 저장');
    shareBtn.type = 'button';
    shareBtn.addEventListener('click', () => { makeShareCard(r); });
    actions.appendChild(shareBtn);
    const again = h('button', 'seal-line', '처음으로');
    again.type = 'button';
    again.addEventListener('click', () => { resetToDoor(); });
    actions.appendChild(again);
    wrap.appendChild(actions);

    root.appendChild(wrap);
    initReveal(wrap);
  }

  function monthTag(m) {
    const tags = [];
    if (m.open) tags.push('문 열림');
    if (m.block) tags.push('조심');
    if (m.money) tags.push('재물');
    if (m.dohwa) tags.push('도화');
    if (m.cheon) tags.push('천을');
    return tags.length ? tags.join(' · ') : '평운';
  }
  function monthListEl(r) {
    const ul = h('ul', 'month-flow');
    r.months.forEach((m) => {
      const li = h('li');
      const mm = h('div', 'mf-row');
      mm.appendChild(h('span', 'mf-m', m.month + '월'));
      const tt = h('div');
      tt.appendChild(h('p', 'mf-t', m.ganji + ' · ' + m.tenGod + ' — ' + m.title));
      tt.appendChild(h('p', 'mf-d', m.desc));
      tt.appendChild(h('p', 'mf-tag' + (m.open ? ' is-open' : '') + (m.block ? ' is-block' : ''), monthTag(m)));
      mm.appendChild(tt);
      li.appendChild(mm);
      ul.appendChild(li);
    });
    return ul;
  }

  function buildPaidReport(r, chart) {
    const out = [];
    const g = r.guide;
    const f = r.fortune;

    // ① 태어날 때 쥐고 온 기운
    const c1 = chapterEl('一', chapterTitle(0, r.catKey));
    dirPara(c1, g.rattle);
    para(c1, r.honor + '의 사주는 ' + r.ilju.gz + ' — ' + r.ilju.img + '. ' + r.ilju.str);
    para(c1, '일간은 ' + r.stem.hanja + ' ' + STEMS[chart.day.stem] + '(' + r.stem.element + ') ' + r.stem.image + '. ' + r.stem.traits);
    para(c1, r.mb.season + '에 태어나 ' + r.mb.tone + '이 있어요. 일간을 돕는 기운이 ' + chart.supportPct + '%로 ' + chart.strength + ' 쪽이에요.');
    if (!overlaps2(r.stem.gift, r.stem.traits)) para(c1, josa(r.stem.gift, '이', '가') + ' 이 사주의 가장 밝은 자리예요.');
    out.push(c1);

    // ② 남들이 모르는 기질의 그늘
    const c2 = chapterEl('二', chapterTitle(1, r.catKey));
    para(c2, r.ilju.shd + ' ' + r.stem.shadow);
    para(c2, '월간 십신은 ' + r.god + ' — ' + r.godPair[0] + ' ' + r.godPair[1]);
    const elLine = '오행 분포는 ' + ELEMENT_ORDER.map((e, i) => e + ' ' + chart.counts[i]).join(' · ') + '이에요. ' + (chart.missing.length ? '빠진 기운은 ' + chart.missing.join(', ') + '이고, 그래서 ' + chart.needed + ' 기운을 보태 주는 쪽이 운을 열어요.' : '가장 약한 기운은 ' + chart.weakest.join(', ') + '이라 그쪽 기운을 채워 주는 쪽이 운을 열어요.');
    para(c2, elLine);
    out.push(c2);

    // ③ 같은 자리에서 반복되는 운의 패턴
    const c3 = chapterEl('三', chapterTitle(2, r.catKey));
    para(c3, r.q.j);
    para(c3, r.ilju.shd + ' ' + r.godPair[1]);
    para(c3, '같은 자리에서 되풀이되는 건 사주가 약해서가 아니라, 그 자리에서 늘 같은 방식으로 기운을 써 왔기 때문이에요.');
    para(c3, r.hint.line);
    out.push(c3);

    // ④ 유독 끌리는 사람의 결
    const c4 = chapterEl('四', chapterTitle(3, r.catKey));
    const flow = LIB.ELEM_FLOW[chart.iljiElement];
    const pullLine = r.catKey === 'money' ? flow.money : (r.catKey === 'career' ? flow.career : flow.love);
    para(c4, '일지 ' + chartBranch(chart) + '의 기운은 ' + chart.iljiElement + '이에요. ' + pullLine);
    para(c4, '사주에서 나온 실은 ' + r.sajuThread.name + ' — ' + r.sajuThread.meaning + '. ' + r.sajuThread.strength + ' ' + r.sajuThread.caution);
    if (r.pickedThread) {
      para(c4, '손이 먼저 간 깃발은 ' + r.pickedThread.name + ' — ' + r.pickedThread.meaning + '. ' + (r.pickedThread.key === r.sajuThread.key ? '뽑은 실과 사주에서 나온 실이 같은 결로 만났어요. 한 길로 모이니 흔들리는 자리도 분명해요.' : '뽑은 실(' + r.pickedThread.meaning + ')과 사주에서 나온 실(' + r.sajuThread.meaning + ')이 겹치지 않아요. 그래서 끌리는 사람과 오래 가는 사람이 다르게 느껴질 수 있어요. ' + r.pickedThread.strength));
    }
    if (chart.cheon || chart.dohwa) {
      const marks = [];
      if (chart.cheon) marks.push('천을귀인');
      if (chart.dohwa) marks.push('도화');
      para(c4, '사주에 ' + josa(marks.join(' · '), '이', '가') + ' 들어 있어요. ' + (chart.dohwa ? '사람들의 눈길을 끄는 자리가 있어요. ' : '') + (chart.cheon ? '어려울 때 손을 내밀어 주는 귀인이 곁에 나타나기 쉬워요.' : ''));
    }
    out.push(c4);

    // ⑤ 2027년 열두 달 월운
    const c5 = chapterEl('五', chapterTitle(4, r.catKey));
    para(c5, r.honor + '의 2027년(정미년)을 달마다 십신으로 읽었어요. 1월은 병오년 끝자리인 신축월, 2월 4일 10:46 입춘부터 정미년의 달이 열려요. ' + (f.stagnant ? runText(f.stagnant) + '은 답이 안 나오는 정체 구간, ' : '') + f.opening + '월 문턱부터 말문과 기운이 트여요. 결정은 문이 열리는 달에, 지키는 결정은 막힌 달에 두세요.');
    c5.appendChild(monthListEl(r));
    out.push(c5);

    // ⑥ 돈과 일의 갈림길
    const c6 = chapterEl('六', chapterTitle(5, r.catKey));
    para(c6, flow.money);
    para(c6, flow.career);
    para(c6, '십신 ' + r.god + '의 결로는 ' + r.godPair[0] + ' 그래서 ' + r.godPair[1]);
    para(c6, '재물성이 드는 달은 ' + (f.moneyMonths.length ? monthsText(f.moneyMonths.slice(0, 3)) : f.opening + '월') + '. 그달에 들어온 돈은 먼저 떼어 두어야 목돈이 돼요.' + (f.docMonths.length ? ' 문서운은 ' + monthsText(f.docMonths.slice(0, 2)) + '에 들어요.' : ''));
    out.push(c6);

    // ⑦ 실 끝에 서 있는 사람
    const c7 = chapterEl('七', chapterTitle(6, r.catKey));
    dirPara(c7, g.candle);
    para(c7, r.fateByType.lead);
    para(c7, r.fateElem.face + ' ' + r.fateElem.mood);
    para(c7, '일하는 결로는 ' + r.fateElem.job + ' 만남의 결은 ' + r.fateByType.meet + ' 쪽이에요.');
    const loveCat = (r.catKey === 'contact' || r.catKey === 'reunion' || r.catKey === 'marriage' || !r.catKey);
    para(c7, (loveCat ? '만남의 시기는 ' + f.dohwa + '월 문턱 — 도화가 켜지는 달이에요. ' : '귀인을 만나는 시기는 ' + f.opening + '월 문턱 — 문이 열리는 달이에요. ') + '조심할 것은 ' + r.fateByType.caution);
    out.push(c7);

    // ⑧ 다음 계절에 열리는 문
    const c8 = chapterEl('八', chapterTitle(7, r.catKey));
    const gb = h('div', 'good-bad');
    const dA = h('div');
    dA.appendChild(h('p', 'gb-k', '취할 것'));
    dA.appendChild(h('p', 'gb-v', cleanText(r.q.a)));
    const dB = h('div');
    dB.appendChild(h('p', 'gb-k', '피할 것'));
    dB.appendChild(h('p', 'gb-v', cleanText(r.q.n)));
    gb.appendChild(dA);
    gb.appendChild(dB);
    c8.appendChild(gb);
    para(c8, '이번 달은 ' + r.tempo.window + '이에요. ' + r.tempo.do + ' 다만 ' + r.tempo.dont);
    c8.appendChild(h('p', 'quote-idiom', cleanText(r.idiomA)));
    const blessing = LIB.BLESSING[chart.dayEl].split('{honor}').join(r.honor);
    para(c8, cleanText(blessing));
    out.push(c8);

    return out;
  }

  function buildStopReport(r, chart) {
    const out = [];
    const S = LIB.STOP;
    const nos = ['一', '二', '三', '四', '五', '六', '七', '八'];
    const T = r.tokens;
    S.chapters.forEach((c, idx) => {
      const ch = chapterEl(nos[idx], c.title);
      if (c.monthList) {
        ch.appendChild(monthListEl(r));
      } else {
        c.paras.forEach((p) => { para(ch, fillTokens(p, T)); });
      }
      out.push(ch);
    });
    return out;
  }

  /* ============================================================
   * 9. 이야기 카드 (1080×1920) — 개인정보 없음
   * ============================================================ */
  const SHARE_CANVAS_ID = 'shareCanvas';
  function makeShareCard(r) {
    let cv = $(SHARE_CANVAS_ID);
    if (!cv) { cv = h('canvas'); cv.id = SHARE_CANVAS_ID; cv.style.display = 'none'; document.body.appendChild(cv); }
    cv.width = 1080; cv.height = 1920;
    const c = cv.getContext('2d');
    const grd = c.createLinearGradient(0, 0, 0, 1920);
    grd.addColorStop(0, '#14110F'); grd.addColorStop(0.65, '#101925'); grd.addColorStop(1, '#14110F');
    c.fillStyle = grd; c.fillRect(0, 0, 1080, 1920);

    // 금빛 실 한 가닥
    c.strokeStyle = r.sajuThread.hex; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-20, 300); c.bezierCurveTo(300, 420, 700, 140, 1100, 360); c.stroke();

    c.fillStyle = '#D89A4A'; c.font = '34px "Gowun Batang", serif';
    c.fillText('실루연 · 달실당', 80, 150);
    c.fillStyle = '#EDE3D0'; c.font = '700 112px "Gowun Batang", serif';
    c.fillText('실루연', 80, 720);

    // 찔리는 한 줄 (줄바꿈)
    c.font = '700 62px "Gowun Batang", serif';
    c.fillStyle = '#EDE3D0';
    wrapCanvasText(c, r.punch, 80, 860, 920, 92);

    // 2027 흐름 세 줄
    c.font = '46px "Gowun Batang", serif';
    c.fillStyle = '#EDE3D0';
    let y = 1200;
    const cardLines = [r.timingLine, r.halfLines[0].text, r.halfLines[1].text];
    cardLines.forEach((line) => { y = wrapCanvasText(c, line, 80, y, 600, 74) + 8; });

    // 봉인 인장 — 무료 이야기 카드에는 초상 이미지를 넣지 않는다 (v4.4)
    c.save();
    c.strokeStyle = 'rgba(216, 154, 74, 0.7)'; c.lineWidth = 4;
    c.strokeRect(760, 1300, 220, 300);
    c.fillStyle = 'rgba(158, 43, 37, 0.92)';
    c.fillRect(815, 1400, 110, 110);
    c.fillStyle = '#F7EDDC'; c.font = '700 68px "Gowun Batang", serif';
    c.fillText('封', 840, 1480);
    c.restore();
    finishShareCard(cv);
  }
  function wrapCanvasText(c, text, x, y, maxW, lh) {
    const chars = String(text).split('');
    const noStart = ',.!?~·」』）)…';
    let line = '';
    let yy = y;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const test = line + ch;
      if (c.measureText(test).width > maxW && line && noStart.indexOf(ch) < 0) {
        c.fillText(line, x, yy); line = ch; yy += lh;
      } else { line = test; }
    }
    if (line) { c.fillText(line, x, yy); yy += lh; }
    return yy;
  }
  function finishShareCard(cv) {
    const c = cv.getContext('2d');
    c.fillStyle = '#D89A4A'; c.font = '34px "Gowun Batang", serif';
    c.fillText('당신의 실 끝에는 누가 서 있을까요', 80, 1800);
    c.fillStyle = 'rgba(237,227,208,0.5)'; c.font = '26px "Gowun Batang", serif';
    c.fillText('이름과 생년월일은 담지 않았어요', 80, 1850);
    try {
      cv.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'silluyeon-story-card.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, 'image/png');
    } catch (e) { /* 무시 */ }
  }

  /* ============================================================
   * 10. 문 · 인트로 연출
   * ============================================================ */
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function isVisited() {
    try { return localStorage.getItem('silluyeon_visited') === '1'; } catch (e) { return false; }
  }
  function markVisited() {
    // 재방문 시에도 신당 입장 애니메이션이 보이도록 visited 로 스킵하지 않음 (건너뛰기 버튼 제공)
  }
  function setGuide(g) {
    state.guide = g;
    $('guideChipName').textContent = LIB.GUIDES[g].name;
    const gd = LIB.GUIDES[g];
    if ($('introGuideImg')) {
      const gi = $('introGuideImg');
      gi.classList.remove('is-swap');
      void gi.offsetWidth;
      gi.src = gd.img;
      gi.alt = '안내자 ' + gd.name;
      gi.classList.add('is-swap');
      $('introGuideLine').textContent = gd.line;
      $('introRattle').textContent = sd(gd.rattle);
    }
    if ($('flagLine')) $('flagLine').textContent = gd.flagLine;
    ['seoha', 'yeonwoo'].forEach((k) => {
      const btn = $(k === 'seoha' ? 'pickSeoha' : 'pickYeonwoo');
      if (btn) btn.classList.toggle('is-on', k === g);
    });
  }

  function clearIntroTimers() {
    state.introTimers.forEach((t) => clearTimeout(t));
    state.introTimers = [];
  }
  function introLater(fn, ms) {
    const t = setTimeout(fn, ms);
    state.introTimers.push(t);
    return t;
  }

  function startIntro() {
    showView('intro');
    ['stageDoors', 'stageCandles', 'stageGuide', 'stageFlag'].forEach((id) => { $(id).hidden = true; });
    // v4.4 — 재방문이어도 인트로 4막은 매번 처음부터. 이전 회차의 클래스를 지우고 다시 재생한다.
    ['stageDoors', 'stageCandles', 'stageGuide', 'stageFlag'].forEach((id) => { $(id).classList.remove('is-playing', 'is-open', 'is-tied'); });
    if ($('threadLine')) $('threadLine').classList.remove('is-drawn');
    $('stageDoors').hidden = false;
    $('stageDoors').classList.add('is-playing');
    setGuide(state.guide);
    // 문 열림
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { $('stageDoors').classList.add('is-open'); });
    });
    introLater(() => {
      $('stageDoors').hidden = true;
      $('stageCandles').hidden = false;
      $('stageCandles').classList.add('is-playing');
      $('candleDir').textContent = sd(LIB.GUIDES[state.guide].rattle);
    }, reduceMotion ? 50 : 1750);
    introLater(() => {
      $('stageCandles').hidden = true;
      $('stageGuide').hidden = false;
      $('stageGuide').classList.add('is-playing');
      setGuide(state.guide);
    }, reduceMotion ? 100 : 3050);
  }

  function buildFlags() {
    const row = $('flagRow');
    clear(row);
    const order = ['cheong', 'jeok', 'hwang', 'baek', 'heuk'];
    order.forEach((key) => {
      const t = LIB.THREADS[key];
      const btn = h('button', 'flag-btn');
      btn.type = 'button';
      btn.dataset.thread = key;
      btn.setAttribute('aria-label', t.name + ' — ' + t.meaning);
      const cloth = h('span', 'flag-cloth');
      btn.appendChild(cloth);
      btn.appendChild(h('span', 'flag-name', t.name));
      btn.appendChild(h('span', 'flag-sub', t.hanja + ' · ' + t.element));
      btn.addEventListener('click', () => pickFlag(key, btn));
      row.appendChild(btn);
    });
  }

  function pickFlag(key, btn) {
    if (state.threadPicked) return;
    state.threadPicked = key;
    const t = LIB.THREADS[key];
    btn.classList.add('is-picked');
    // 실이 깃발 끝에서 아래로 흐른다
    const path = $('threadPath');
    const rect = btn.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    path.setAttribute('d', 'M ' + x + ' 250 C ' + (x - 40) + ' 430, ' + (x + 30) + ' 560, 195 820');
    path.setAttribute('stroke', t.hex);
    path.style.strokeDasharray = '700';
    path.style.strokeDashoffset = '700';
    const svg = $('threadLine');
    svg.classList.add('is-drawn');
    requestAnimationFrame(() => {
      path.style.transition = 'stroke-dashoffset 1.15s cubic-bezier(.3,.6,.3,1)';
      path.style.strokeDashoffset = '0';
    });
    $('stageFlag').classList.add('is-tied');
    const tied44 = (window.Sillu44Copy && window.Sillu44Copy.voice) ? window.Sillu44Copy.voice[state.guide === 'yeonwoo' ? 'yeonwoo' : 'seoha'].tied : '';
    $('flagDir').textContent = sd(tied44 || (state.guide === 'yeonwoo' ? '실이 깃발에 닿았다.' : '실이 깃발에 닿았어요.'));
    introLater(() => { finishIntro(); }, reduceMotion ? 60 : 1250);
  }

  function finishIntro() {
    clearIntroTimers();
    markVisited();
    goIntake();
  }

  function skipIntro() {
    clearIntroTimers();
    markVisited();
    goIntake();
  }

  function goIntake() {
    clearIntroTimers();
    showView('intake');
    const g = LIB.GUIDES[state.guide];
    $('intakeDir').textContent = sd(g.candle);
    $('intakeSub').textContent = g.lineAlt;
    if (state.threadPicked && state.gender === null) { /* noop */ }
  }

  function resetToDoor() {
    state.chart = null; state.reading = null; state.unlocked = false; state.unlockedBy = null;
    state.category = null; state.questionIndex = null; state.gender = null; state.threadPicked = null; state.portraitType = 'next';
    state.payMethod = null; state.payPhone = ''; state.payConsent = false;
    clearIntakeUI();
    showView('door');
    refreshResumeButton();
  }

  /* ============================================================
   * 11. 입력 폼
   * ============================================================ */
  const HOUR_LABELS = ['자시 (23:00~01:00)', '축시 (01:00~03:00)', '인시 (03:00~05:00)', '묘시 (05:00~07:00)', '진시 (07:00~09:00)', '사시 (09:00~11:00)', '오시 (11:00~13:00)', '미시 (13:00~15:00)', '신시 (15:00~17:00)', '유시 (17:00~19:00)', '술시 (19:00~21:00)', '해시 (21:00~23:00)'];

  function initIntakeForm() {
    // 시각
    const hs = $('inHour');
    clear(hs);
    const o0 = h('option', null, '모르겠어요 (시주 없이 여섯 글자)');
    o0.value = '';
    hs.appendChild(o0);
    HOUR_LABELS.forEach((lab, i) => {
      const o = h('option', null, lab);
      o.value = String(i);
      hs.appendChild(o);
    });
    // 음력 셀렉트
    const ly = $('inLunarY'), lm = $('inLunarM'), ld = $('inLunarD');
    clear(ly); clear(lm); clear(ld);
    for (let y = 1940; y <= 2012; y++) { const o = h('option', null, y + '년'); o.value = String(y); ly.appendChild(o); }
    for (let m = 1; m <= 12; m++) { const o = h('option', null, m + '월'); o.value = String(m); lm.appendChild(o); }
    for (let d = 1; d <= 30; d++) { const o = h('option', null, d + '일'); o.value = String(d); ld.appendChild(o); }
    ly.value = '2001'; lm.value = '1'; ld.value = '1';

    // 양력/음력
    document.querySelectorAll('input[name="calendar"]').forEach((r) => {
      r.addEventListener('change', () => {
        const lunar = document.querySelector('input[name="calendar"]:checked').value === 'lunar';
        $('solarRow').hidden = lunar;
        $('lunarRow').hidden = !lunar;
      });
    });

    // 성별
    document.querySelectorAll('[data-gender]').forEach((b) => {
      b.addEventListener('click', () => {
        const gv = b.dataset.gender;
        state.gender = gv === 'none' ? null : gv;
        document.querySelectorAll('[data-gender]').forEach((x) => x.classList.remove('is-on'));
        b.classList.add('is-on');
      });
    });
  }

  function buildCategoryGrid() {
    const grid = $('catGrid');
    clear(grid);
    LIB.CAT_ORDER.forEach((key) => {
      const c = LIB.CATS[key];
      const btn = h('button', 'cat-btn');
      btn.type = 'button';
      btn.dataset.cat = key;
      btn.appendChild(h('span', 'cat-num', c.num));
      btn.appendChild(document.createTextNode(c.name));
      btn.addEventListener('click', () => {
        state.category = key;
        state.questionIndex = null;
        grid.querySelectorAll('.cat-btn').forEach((x) => x.classList.remove('is-on'));
        btn.classList.add('is-on');
        $('catHint').hidden = true;
        buildQuestionSelect(key);
        $('inConcern').placeholder = c.placeholder;
      });
      grid.appendChild(btn);
    });
  }

  function buildQuestionSelect(catKey) {
    const row = $('qRow');
    const sel = $('inQuestion');
    clear(sel);
    const o0 = h('option', null, '질문은 고르지 않을래요 (분류의 결로 읽어요)');
    o0.value = '';
    sel.appendChild(o0);
    LIB.Q[catKey].forEach((item, i) => {
      const o = h('option', null, item.q);
      o.value = String(i);
      sel.appendChild(o);
    });
    sel.onchange = () => { state.questionIndex = sel.value === '' ? null : Number(sel.value); };
    row.hidden = false;
  }

  function clearIntakeUI() {
    if ($('intakeForm')) $('intakeForm').reset();
    ['catGrid'].forEach((id) => { if ($(id)) $(id).querySelectorAll('.cat-btn').forEach((x) => x.classList.remove('is-on')); });
    document.querySelectorAll('[data-gender]').forEach((x) => x.classList.remove('is-on'));
    if ($('qRow')) $('qRow').hidden = true;
    if ($('catHint')) $('catHint').hidden = false;
    if ($('formError')) $('formError').hidden = true;
    if ($('solarRow')) { $('solarRow').hidden = false; $('lunarRow').hidden = true; }
  }

  function onIntakeSubmit(ev) {
    ev.preventDefault();
    const errEl = $('formError');
    errEl.hidden = true;
    const calendar = document.querySelector('input[name="calendar"]:checked').value;
    let solar = null;
    let lunar = null;
    if (calendar === 'solar') {
      const v = $('inSolarDate').value;
      if (!v) { showFormError('태어난 날을 먼저 골라 주세요.'); return; }
      const parts = v.split('-').map(Number);
      if (parts[0] < 1940 || parts[0] > 2012) { showFormError('생년월일은 1940년~2012년 사이만 볼 수 있어요.'); return; }
      solar = { y: parts[0], m: parts[1], d: parts[2] };
    } else {
      const ly = Number($('inLunarY').value), lm = Number($('inLunarM').value), ld = Number($('inLunarD').value);
      const leap = $('inLunarLeap').checked;
      const conv = lunarToSolar(ly, lm, ld, leap);
      if (conv.error) { showFormError(conv.error); return; }
      solar = conv.solar;
      lunar = { y: ly, m: lm, d: ld, leap: leap };
    }
    if (!state.category) {
      $('catHint').hidden = false;
      $('catHint').textContent = '어느 쪽 이야기인지 하나만 골라 주세요.';
      showFormError('마음에 걸리는 쪽을 하나 골라 주세요.');
      return;
    }
    const hourVal = $('inHour').value;
    const inp = {
      name: $('inName').value.slice(0, 16),
      calendar: calendar,
      solar: solar,
      lunar: lunar,
      hourBranch: hourVal === '' ? null : Number(hourVal),
      gender: state.gender,
      category: state.category,
      questionIndex: state.questionIndex,
      concern: $('inConcern').value.slice(0, 200),
      stopContact: $('inStop').checked
    };
    state.chart = computeChart(inp);
    // 고민마다 먼저 열 초상이 다르다(연애=다음 인연, 결혼=배우자, 그 밖=귀인)
    state.portraitType = (CAT_VIEW[state.category] && CAT_VIEW[state.category].portrait) || 'next';
    state.payMethod = null;
    state.payPhone = '';
    state.payConsent = false;
    state.reading = buildReading(state.chart);
    saveSession();
    startScreenSequence();
  }

  function showFormError(msg) {
    const e = $('formError');
    e.textContent = msg;
    e.hidden = false;
    e.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ============================================================
   * 12. 빈 자수 병풍 연출
   * ============================================================ */
  function startScreenSequence() {
    const ov = $('view-screen');
    const r = state.reading;
    ov.hidden = false;
    ov.classList.remove('go');
    // 두 실: 뽑은 실(있으면) + 사주에서 나온 실
    $('screenPathA').setAttribute('stroke', r.pickedThread ? r.pickedThread.hex : r.sajuThread.hex);
    $('screenPathB').setAttribute('stroke', r.sajuThread.hex);
    $('screenDir').textContent = sd(r.guide.screen);
    $('screenSpark').setAttribute('fill', r.sajuThread.hex);
    void ov.offsetWidth;
    requestAnimationFrame(() => { ov.classList.add('go'); });
    if (state.screenTimer) clearTimeout(state.screenTimer);
    state.screenTimer = setTimeout(finishScreenSequence, reduceMotion ? 120 : 2500);
  }
  function finishScreenSequence() {
    if (state.screenTimer) { clearTimeout(state.screenTimer); state.screenTimer = null; }
    $('view-screen').hidden = true;
    showView('result');
    renderResult();
  }

  /* ============================================================
   * 13. 모달 · 푸터 · 결제 복귀
   * ============================================================ */
  const MODALS = {
    terms: { title: '이용약관', paras: [
      '실루연은 사주 여덟 글자를 바탕으로 타고난 결과 인연의 흐름을 읽어 주는 콘텐츠 서비스예요. 상징과 오락, 자기성찰을 위한 안내이며 점술·의학·법률·투자 조언이 아니에요.',
      '서하·연우는 실루연이 만든 오리지널 가상 캐릭터입니다.',
      '실루연의 그림과 문장은 실루연이 직접 제작하고 검수한 창작 콘텐츠예요. 결과는 참고용이며 중요한 결정은 스스로 판단해 주세요.',
      '인연 초상은 사주 기운을 그림으로 그린 상징 초상이며 실제 인물의 얼굴과 무관해요.'
    ] },
    refund: { title: '환불정책', paras: [
      '결과가 열리지 않았거나 결제 오류가 났다면 전액 환불해 드려요.',
      '디지털 콘텐츠의 특성상 여덟 장을 모두 열람한 뒤에는 환불이 어려워요. 결제 전에 무료 체험으로 결과의 구성을 먼저 확인할 수 있어요.'
    ] },
    privacy: { title: '개인정보처리방침', paras: [
      '이름·생년월일시·고민은 이 기기의 브라우저 안에서만 계산되고 외부로 전송하지 않아요. 다시 들어왔을 때 이어볼 수 있도록 이 브라우저에만(자동 저장) 남고, 문 화면의 다른 사람 사주로 새로 보기를 누르면 바로 지워져요.',
      '정식 판매를 시작하면 결제 승인과 주문 확인을 위해서만 필요한 정보를 처리하고, 그 밖의 목적으로 쓰지 않아요.',
      '남긴 이야기는 확인 후에만 공개되며, 지금 체험 단계에서는 어디에도 저장하지 않아요.'
    ] },
    contact: { title: '고객문의', paras: [
      '문의는 실루연 공식 채널로 받아요. 정식 오픈 전이라 답이 늦을 수 있어요.',
      '결제·환불 문의는 주문번호를 함께 알려 주시면 빠르게 확인할 수 있어요.'
    ] }
  };

  function openModal(key) {
    const m = MODALS[key];
    if (!m) return;
    $('modalTitle').textContent = m.title;
    const body = $('modalBody');
    clear(body);
    m.paras.forEach((p) => body.appendChild(h('p', null, p)));
    if (key === 'terms') body.appendChild(h('p', 'm-note', '시행일 2027-01-01 · 실루연 v4.3'));
    $('modal').hidden = false;
    $('modalClose').focus();
  }
  function closeModal() { $('modal').hidden = true; }

  /* ============================================================
   * 14. 초기화
   * ============================================================ */
  /* ============================================================
   * 15. v4.2 라이브 효과 — 금분·청자 입자 Canvas, 스크롤 리빌
   * ============================================================ */
  const FX = { cv: null, ctx: null, parts: [], w: 0, h: 0, dpr: 1, last: 0 };
  function resizeFx() {
    const cv = FX.cv;
    if (!cv) return;
    FX.dpr = Math.min(window.devicePixelRatio || 1, 2);
    FX.w = window.innerWidth; FX.h = window.innerHeight;
    cv.width = Math.round(FX.w * FX.dpr); cv.height = Math.round(FX.h * FX.dpr);
    cv.style.width = FX.w + 'px'; cv.style.height = FX.h + 'px';
    if (FX.ctx) FX.ctx.setTransform(FX.dpr, 0, 0, FX.dpr, 0, 0);
  }
  function initFx() {
    const cv = $('fxCanvas');
    if (!cv || !cv.getContext) return;
    FX.cv = cv; FX.ctx = cv.getContext('2d');
    resizeFx();
    window.addEventListener('resize', resizeFx);
    const n = FX.w < 500 ? 34 : 56;
    for (let i = 0; i < n; i++) {
      FX.parts.push({
        x: Math.random() * FX.w, y: Math.random() * FX.h,
        r: 0.7 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -(0.12 + Math.random() * 0.42),
        a: 0.25 + Math.random() * 0.6,
        ph: Math.random() * Math.PI * 2,
        sp: 0.6 + Math.random() * 1.6,
        teal: Math.random() < 0.28
      });
    }
    if (reduceMotion) return;
    FX.last = 0;
    requestAnimationFrame(fxLoop);
  }
  function fxLoop(t) {
    if (!FX.ctx) return;
    requestAnimationFrame(fxLoop);
    if (FX.last && t - FX.last < 28) return;
    FX.last = t;
    const c = FX.ctx;
    c.clearRect(0, 0, FX.w, FX.h);
    const boost = (state.view === 'door' || state.view === 'intro') ? 1 : 0.5;
    for (let i = 0; i < FX.parts.length; i++) {
      const p = FX.parts[i];
      p.x += p.vx; p.y += p.vy; p.ph += 0.02 * p.sp;
      if (p.y < -10) { p.y = FX.h + 10; p.x = Math.random() * FX.w; }
      if (p.x < -10) p.x = FX.w + 10;
      if (p.x > FX.w + 10) p.x = -10;
      const tw = 0.55 + 0.45 * Math.sin(p.ph);
      const alpha = p.a * tw * boost;
      const col = p.teal ? '94,168,158' : '232,178,96';
      c.beginPath();
      c.fillStyle = 'rgba(' + col + ',' + alpha.toFixed(3) + ')';
      c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      c.fill();
      if (p.r > 2.1) {
        c.beginPath();
        c.fillStyle = 'rgba(' + col + ',' + (alpha * 0.16).toFixed(3) + ')';
        c.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  function initReveal(root) {
    const els = root.querySelectorAll('[data-reveal]');
    if (!els.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    els.forEach((el, i) => {
      el.style.transitionDelay = Math.min(i * 70, 280) + 'ms';
      io.observe(el);
    });
    setTimeout(() => { els.forEach((e) => e.classList.add('in')); }, 900);
  }

  function init() {
    initIntakeForm();
    buildCategoryGrid();
    buildFlags();
    initFx();

    // 가격표 읽기 + 고정 마감 카운트다운 1초 갱신 (마감 지나면 자동 정가 전환)
    loadPricing().then(() => refreshTimesale());
    setInterval(refreshTimesale, 1000);

    $('doorOpenBtn').addEventListener('click', () => {
      if (reduceMotion) { goIntake(); }
      else { startIntro(); }
    });
    if ($('doorResumeBtn')) $('doorResumeBtn').addEventListener('click', openResume);
    if ($('doorNewBtn')) $('doorNewBtn').addEventListener('click', () => { clearSession(); refreshResumeButton(); });
    $('skipBtn').addEventListener('click', skipIntro);
    $('pickSeoha').addEventListener('click', () => { setGuide('seoha'); });
    $('pickYeonwoo').addEventListener('click', () => { setGuide('yeonwoo'); });
    $('guideNextBtn').addEventListener('click', () => {
      clearIntroTimers();
      $('stageGuide').hidden = true;
      $('stageFlag').hidden = false;
      $('stageFlag').classList.add('is-playing');
      buildFlags();
      $('flagLine').textContent = LIB.GUIDES[state.guide].flagLine;
    });
    $('screenSkip').addEventListener('click', finishScreenSequence);
    $('intakeForm').addEventListener('submit', onIntakeSubmit);

    $('guideSwitch').addEventListener('click', () => {
      const next = state.guide === 'seoha' ? 'yeonwoo' : 'seoha';
      state.guide = next;
      $('guideChipName').textContent = LIB.GUIDES[next].name;
      if (state.chart) {
        state.reading = buildReading(state.chart);
        saveSession();
        if (state.view === 'result') renderResult();
        else if (state.view === 'offer') renderOffer();
        else if (state.view === 'report') renderReport();
      }
    });

    $('modalClose').addEventListener('click', closeModal);
    $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });
    document.querySelectorAll('.footer-link').forEach((b) => {
      b.addEventListener('click', () => openModal(b.dataset.modal));
    });

    handlePaymentReturn();
    showView('door');
    refreshResumeButton();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
