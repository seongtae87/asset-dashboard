// 집사기 화면. 집을 사기 전에 확인할 10가지를 계산하거나 점검한다. 입력한 내용은 이 기기에만 저장된다.
// 대출·세금 기준은 RULES에 모아 두었다. 제도가 바뀌면 여기와 날짜만 고친다.
const Buy = (() => {
  const RULES = {
    asof: '2026년 12월 26일',
    dsr: 40,
    stress: { reg: 3.0, cap: 3.0, loc: 0.75 },
    // 스트레스 금리를 얼마나 반영하는지 (5년 고정 기준)
    product: { 변동형: 1, '5년 고정 후 변동': 0.8, '5년마다 바뀌는 고정': 0.4, '끝까지 고정': 0 },
    ltv: { reg: { first: 70, none: 40, move: 40, multi: 0 }, cap: { first: 70, none: 70, move: 70, multi: 0 }, loc: { first: 80, none: 70, move: 70, multi: 60 } },
    years: { reg: 30, cap: 30, loc: 40 },
    regulated: ['41111', '41115', '41117', '41131', '41133', '41135', '41173', '41210', '41290', '41310', '41430', '41450', '41463', '41465', '41597'],
  };
  const MAN = 1e4, EOK = 1e8;

  /* ---------- 계산 ---------- */
  const pay = (loan, rate, years, how = 'level') => {
    const i = rate / 1200, n = years * 12;
    if (!(loan > 0) || !(n > 0)) return { first: 0, last: 0, interest: 0 };
    if (how === 'equal') return { first: loan / n + loan * i, last: loan / n * (1 + i), interest: loan * i * (n + 1) / 2 };
    if (how === 'bullet') return { first: loan * i, last: loan * i + loan, interest: loan * i * n };
    const m = i ? loan * i / (1 - Math.pow(1 + i, -n)) : loan / n;
    return { first: m, last: m, interest: m * n - loan };
  };
  const balance = (loan, rate, years, months) => {
    const i = rate / 1200, n = years * 12, k = Math.min(months, n);
    if (!i) return loan * (1 - k / n);
    return loan * (Math.pow(1 + i, n) - Math.pow(1 + i, k)) / (Math.pow(1 + i, n) - 1);
  };
  const capOf = (price, area) => area === 'loc' ? Infinity : price <= 15 * EOK ? 6 * EOK : price <= 25 * EOK ? 4 * EOK : 2 * EOK;
  // 집값 비율, 소득, 가격별 상한 셋 중 가장 작은 값이 빌릴 수 있는 금액이다
  const limit = o => {
    const years = Math.min(o.years, RULES.years[o.area]), ltv = RULES.ltv[o.area][o.who];
    const rate = o.rate + RULES.stress[o.area] * RULES.product[o.product], i = rate / 1200, n = years * 12;
    const room = Math.max(0, o.income * RULES.dsr / 100 - o.debt) / 12;
    const byIncome = i ? room * (1 - Math.pow(1 + i, -n)) / i : room * n;
    const parts = { ltv: o.price * ltv / 100, dsr: byIncome, cap: ltv ? capOf(o.price, o.area) : 0 };
    return { ...parts, years, rate, ltvPct: ltv, max: Math.max(0, Math.min(parts.ltv, parts.dsr, parts.cap)) };
  };
  const taxOf = o => {
    if (o.office) return { rate: 4, acq: o.price * 0.04, edu: o.price * 0.004, farm: o.price * 0.002, cut: 0, total: o.price * 0.046 };
    const step = o.reg ? o.homes : o.homes - 1;  // 조정대상지역이 아니면 한 채씩 늦게 중과된다
    let rate, edu, farm;
    if (step >= 3) [rate, edu, farm] = [12, 0.4, 1.0];
    else if (step === 2) [rate, edu, farm] = [8, 0.4, 0.6];
    else {
      rate = o.price <= 6 * EOK ? 1 : o.price <= 9 * EOK ? Math.round((o.price / EOK * 2 / 3 - 3) * 100) / 100 : 3;
      edu = rate / 10; farm = 0.2;
    }
    let acq = o.price * rate / 100, e = o.price * edu / 100;
    const cut = o.first && o.homes === 1 && o.price <= 12 * EOK ? Math.min(acq, 200 * MAN) : 0;
    if (cut) { e *= (acq - cut) / acq; acq -= cut; }
    const f = o.m2 > 85 ? o.price * farm / 100 : 0;
    return { rate, acq, edu: e, farm: f, cut, total: acq + e + f };
  };
  // 법정 상한. 실제로는 이 안에서 협의한다
  const fee = (price, office) => {
    if (office) return price * 0.005;
    if (price < 5000 * MAN) return Math.min(price * 0.006, 25 * MAN);
    if (price < 2 * EOK) return Math.min(price * 0.005, 80 * MAN);
    return price * (price < 9 * EOK ? 0.004 : price < 12 * EOK ? 0.005 : price < 15 * EOK ? 0.006 : 0.007);
  };
  const stamp = price => price <= EOK ? 0 : price <= 10 * EOK ? 15 * MAN : 35 * MAN;
  const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

  /* ---------- 등기부 글자 읽기 ---------- */
  const KINDS = [
    [/신탁/, '신탁', 2, '집주인이 신탁회사입니다. 신탁원부를 떼어 보고, 신탁회사 동의 없이 계약하면 안 됩니다.'],
    [/예고등기/, '예고등기', 2, '소유권을 다투는 소송이 있다는 표시입니다.'],
    [/가등기/, '가등기', 2, '나중에 다른 사람에게 소유권이 넘어갈 수 있습니다. 말소 전에는 계약을 피하세요.'],
    [/가처분/, '가처분', 2, '소유권 다툼이 있다는 표시입니다. 말소 전에는 계약을 피하세요.'],
    [/경매개시결정/, '경매개시결정', 2, '경매가 진행 중입니다.'],
    [/가압류/, '가압류', 2, '집주인에게 못 받은 돈이 있는 사람이 묶어 둔 것입니다. 잔금 전에 말소돼야 합니다.'],
    [/압류/, '압류', 2, '세금 등을 밀린 상태입니다. 잔금 전에 말소돼야 합니다.'],
    [/임차권/, '임차권등기', 2, '보증금을 못 돌려받은 세입자가 있습니다.'],
    [/환매/, '환매특약', 2, '전 주인이 다시 사 갈 권리가 있습니다.'],
    [/전세권/, '전세권', 1, '전세 세입자가 있습니다. 잔금 때 말소되는지 확인하세요.'],
    [/지상권|지역권/, '지상권·지역권', 1, '다른 사람이 땅을 쓸 권리가 있습니다.'],
    [/근저당권|저당권/, '근저당', 1, '집을 담보로 빌린 돈입니다. 잔금 때 갚고 말소하는 조건을 계약서에 넣으세요.']];
  const readRegistry = text => {
    const t = String(text).replace(/\r/g, '').split(/주요\s*등기사항\s*요약/)[0].replace(/^[ \t]*(\d{1,3}(?:-\d{1,2})?)[ \t]*\n\s*(?=[가-힣]|\d+(?:-\d+)?번)/gm, '$1 ');
    let sec = '', cur = null;
    const list = [];
    for (const line of t.split('\n')) {
      const s = line.match(/([갑을])\s*구\s*[】\])]/) || line.match(/^\W*([갑을])\s*구(?:\s|$|\()/);
      if (s) { sec = s[1]; cur = null; continue; }
      const m = line.match(/^\s*(\d{1,3}(?:-\d{1,2})?)(?:\s*\(전\s*\d+\))?\s+(.+)$/);
      if (m && /^(소유권|공유|합유|신탁|가등기|가처분|가압류|압류|근저당|저당|전세권|주택임차|상가.*임차|임차권|지상권|지역권|환매|강제경매|임의경매|경매|예고|금지|\d+(-\d+)?번|등기명의인)/.test(m[2])) {
        cur = { sec, no: m[1], title: m[2].split(/\d{4}년/)[0].trim(), body: m[2] };
        list.push(cur);
      } else if (cur) { cur.body += ' ' + line.trim(); if (cur.lines === undefined) { cur.lines = 1; if (!/\d{4}년/.test(cur.body.slice(0, cur.title.length + 5))) cur.title += line.split(/\d{4}년/)[0].trim(); } }
    }
    const dead = new Set();
    for (const e of list) if (/말소/.test(e.title) && !/말소회복/.test(e.title)) for (const n of e.title.matchAll(/(\d+(?:-\d+)?)번/g)) dead.add(e.sec + n[1]);
    const money = b => { const m = b.match(/(?:채권최고액|청구금액|채권액|전세금|임차보증금)\s*(?:금)?\s*([\d,]{4,})\s*원/); return m ? +m[1].replace(/,/g, '') : null; };
    const live = [];
    for (const e of list) {
      if (e.no.includes('-') || dead.has(e.sec + e.no) || /말소/.test(e.title)) continue;
      const k = KINDS.find(k => k[0].test(e.title));
      if (!k) continue;
      let amount = money(e.body);
      for (const c of list) if (c.sec === e.sec && c.no.startsWith(e.no + '-') && /변경/.test(c.title) && !dead.has(c.sec + c.no)) amount = money(c.body) ?? amount;
      live.push({ sec: e.sec, no: e.no, kind: k[1], level: k[2], why: k[3], amount, date: (e.body.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/) || []).slice(1).map(v => v.padStart(2, '0')).join('-') });
    }
    return { count: list.length, dead: dead.size, live, sum: live.reduce((a, e) => a + (e.amount || 0), 0) };
  };

  /* ---------- 계약서 글자 읽기 ---------- */
  const CLAUSES = [
    ['잔금 날짜', /잔금[\s\S]{0,80}?(\d{1,2}\s*월|\d{4}\s*[.\-/년])/, '잔금 날짜가 안 보입니다.', ''],
    ['계약 해제와 위약금', /위약금|손해배상|배액|해제/, '누가 어기면 얼마를 무는지 안 보입니다.', '매도인 또는 매수인이 계약을 어기면 상대방은 계약을 해제할 수 있고, 위약금은 계약금으로 한다.'],
    ['근저당 말소', /(근저당|담보|저당|채무)[\s\S]{0,60}(말소|상환|해지)/, '집에 걸린 빚을 언제 갚는지 안 보입니다.', '매도인은 잔금일까지 등기부의 근저당권 등 모든 제한을 자기 비용으로 말소한다.'],
    ['계약 후 등기 변동 금지', /(잔금|이전)[\s\S]{0,60}(새로운|추가|변동|설정하지|권리\s*변동)/, '계약한 뒤 집주인이 새로 대출받는 것을 막는 조항이 안 보입니다.', '매도인은 계약일부터 소유권이전등기일까지 새로운 담보권이나 임차권을 설정하지 않는다. 어기면 매수인은 계약을 해제하고 위약금을 청구할 수 있다.'],
    ['대출이 안 나올 때', /대출[\s\S]{0,60}(불가|거절|부결|안\s*(나|되)|승인되지|미승인|실행되지)/, '대출이 거절되면 계약금을 잃을 수 있습니다.', '매수인의 잘못 없이 주택담보대출이 승인되지 않으면 계약은 무효로 하고, 매도인은 계약금을 즉시 돌려준다.'],
    ['누수 등 하자 책임', /누수|하자/, '숨은 하자를 누가 고치는지 안 보입니다.', '잔금일부터 6개월 안에 발견된 누수 등 중대한 하자는 매도인이 수리비를 부담한다.'],
    ['살던 사람 이사', /(명도|퇴거|인도|임차인|세입자)/, '살던 사람이 언제 나가는지 안 보입니다.', '매도인은 잔금일까지 점유자를 모두 내보내고 집을 비워서 넘긴다.'],
    ['관리비와 공과금 정산', /(관리비|공과금|재산세|장기수선)/, '밀린 관리비를 누가 내는지 안 보입니다.', '잔금일 전날까지의 관리비, 공과금은 매도인이 낸다. 장기수선충당금은 따로 정산한다.'],
    ['토지거래허가', /토지\s*거래\s*(계약)?\s*허가/, '서울과 경기 일부는 허가를 받아야 합니다. 해당 지역이면 넣으세요.', '토지거래허가를 받지 못하면 계약은 무효로 하고, 매도인은 받은 돈을 즉시 돌려준다.']];
  const TRAPS = [
    [/(현\s*(시설)?\s*상태|현황\s*(그대로|대로))/, '"지금 상태 그대로" 산다는 말이 있습니다. 하자 책임을 묻기 어려워질 수 있으니 누수 등은 예외로 적으세요.'],
    [/(책임을?\s*(지지|묻지)\s*(않|아니)|이의를?\s*(제기하지|하지)\s*(않|아니))/, '책임을 안 진다거나 이의를 안 한다는 말이 있습니다. 누구에게 불리한 말인지 확인하세요.'],
    [/(반환하지\s*(않|아니)|환불\s*(불가|하지)|돌려주지\s*않)/, '돈을 돌려주지 않는다는 말이 있습니다. 어떤 경우인지 확인하세요.'],
    [/(대리인|위임)/, '대리인이 나옵니다. 위임장과 인감증명서를 보고, 집주인과 직접 통화하세요.'],
    [/(신탁)/, '신탁이라는 말이 있습니다. 신탁회사 동의서를 확인하고, 돈은 신탁회사가 정한 계좌로만 보내세요.'],
    [/(전매|명의\s*변경|다운|업\s*계약|실제\s*거래\s*금액과)/, '거래 금액이나 명의를 다르게 적자는 뜻일 수 있습니다. 과태료 대상입니다.']];
  const readContract = text => ({ clauses: CLAUSES.map(c => ({ name: c[0], ok: c[1].test(text), why: c[2], fix: c[3] })), traps: TRAPS.filter(t => t[0].test(text)).map(t => t[1]) });

  /* ---------- 저장 ---------- */
  const KEY = 'auctionBuy.v1';
  let S = { price: 80000, m2: 84, area: 'reg', who: 'none', homes: 1, office: false, income: 7000, debt: 0, loan: 30000, rate: 4.2, years: 30, product: '5년마다 바뀌는 고정',
    etc: 100, move: 200, fix: 0, take: 0, auction: false, hold: 5, work: '', cands: [], code: '', name: '', place: '' };
  const load = () => { try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {} };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  /* ---------- 화면 부품 ---------- */
  const W = man => won(man * MAN);
  const num = (k, label, unit = '만원', step = 'any') => `<label class="fl"><span>${label}</span><span class="fi"><input type="number" inputmode="decimal" min="0" step="${step}" data-k="${k}" value="${S[k]}"><i>${unit}</i></span>${unit === '만원' ? `<small data-h="${k}">${W(+S[k] || 0)}</small>` : ''}</label>`;
  const sel = (k, label, opts) => `<label class="fl"><span>${label}</span><select data-k="${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(S[k]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const box = (k, label) => `<label class="ck"><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}> ${label}</label>`;
  const kv = rows => `<dl class="kv">${rows.map(r => `<dt>${r[0]}</dt><dd class="${r[2] || ''}">${r[1]}</dd>`).join('')}</dl>`;
  const note = t => `<p class="note" style="margin-top:12px">${t}</p>`;
  const AREA = [['reg', '규제지역 (서울 전체, 경기 일부)'], ['cap', '규제지역이 아닌 수도권'], ['loc', '지방']];
  const WHO = [['first', '생애 처음 사는 집'], ['none', '집이 없음 (전에 산 적 있음)'], ['move', '1주택, 지금 집을 팔고 이사'], ['multi', '집을 한 채 더 사는 경우']];
  // 입력칸을 고치면 결과 부분만 다시 그려서 입력 중인 칸이 끊기지 않는다
  const wire = draw => {
    const root = $('dlg'), out = root.querySelector('[data-out]'), paint = () => { out.innerHTML = draw(); };
    root.querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => {
      const k = el.dataset.k;
      S[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, +el.value || 0) : k === 'homes' ? +el.value : el.value;
      const h = root.querySelector(`[data-h="${k}"]`); if (h) h.textContent = W(S[k]);
      save(); paint();
    }));
    paint();
  };
  const copyBtn = (label, text) => `<button type="button" class="more" data-copy="${esc(text)}">${label}</button>`;
  const link = (href, t) => `<a target="_blank" rel="noopener noreferrer" href="${esc(href)}">${esc(t)}</a>`;

  /* ---------- 1, 2 실거래가 ---------- */
  let META, deals = {}, pickC = null;
  const base = 'deals/';
  // 거래 파일은 압축 후 암호화돼 있다. 열쇠(D.dk)는 비밀번호로 연 앱 자료 안에 있다
  const getJson = async f => {
    const r = await fetch(base + f + '.bin'); if (!r.ok) throw new Error(r.status);
    const b = new Uint8Array(await r.arrayBuffer()), k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(D.dk), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12));
    return new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  };
  // 단지 자료: [종류, 동 번호, 이름, 지번, 준공, [[yyyymmdd, 면적, 층, 만원, 직거래]...]]
  const near = (c, m2) => c[5].filter(d => Math.abs(d[1] / m2 - 1) <= 0.1);
  // 매일 오차를 재는 방법과 같다: 최근 거래 5건의 면적당 가격 가운데값
  const estimate = (c, m2, low = false) => {
    const rows = near(c, m2).filter(d => !d[4] && (d[2] < 0) === low).slice(-5);
    if (!rows.length) return null;
    const err = META?.err?.[`같은 지번 ${c[0]}${rows.length === 1 ? ' 1건' : ''}`];
    return { price: median(rows.map(d => d[3] / d[1])) * m2, n: rows.length, last: rows[rows.length - 1][0], err: err ? err[0] : 0.1, bad: err ? err[1] : 0.3 };
  };
  const ym = d => `${String(d).slice(2, 4)}.${String(d).slice(4, 6)}`;
  const chart = rows => {
    const w = Math.max(300, Math.min(600, $('dlg').clientWidth - 32)), h = 230, L = 50, R = 12, T = 12, B = 26;
    const x0 = +String(rows[0][0]).slice(0, 4) * 12 + +String(rows[0][0]).slice(4, 6) - 1;
    const pos = d => { const s = String(d); return +s.slice(0, 4) * 12 + +s.slice(4, 6) - 1 + (+s.slice(6) - 1) / 31; };
    const x1 = Math.max(pos(rows[rows.length - 1][0]), x0 + 1), v = rows.map(d => d[3]);
    let lo = Math.min(...v), hi = Math.max(...v); const raw = Math.max((hi - lo) / 3, hi * 0.02), p = Math.pow(10, Math.floor(Math.log10(raw)));
    const st = [1, 2, 5, 10].map(m => m * p).find(s => s >= raw); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; if (lo === hi) hi += st;
    const X = m => L + (m - x0) / (x1 - x0) * (w - L - R), Y = n => T + (hi - n) / (hi - lo) * (h - T - B);
    const tick = n => n >= 10000 ? +(n / 10000).toFixed(2) + '억' : n.toLocaleString() + '만';
    let g = ''; for (let n = lo; n <= hi + 1e-6; n += st) g += `<line x1="${L}" x2="${w - R}" y1="${Y(n)}" y2="${Y(n)}" stroke="#E2E8F0"/><text x="${L - 6}" y="${Y(n) + 4}" text-anchor="end">${tick(n)}</text>`;
    const months = {}; rows.forEach(d => (months[Math.floor(pos(d[0]))] ??= []).push(d[3]));
    const mid = Object.entries(months).map(([m, a]) => [+m + 0.5, median(a)]).sort((a, b) => a[0] - b[0]);
    const span = x1 - x0, every = span > 15 ? 6 : span > 6 ? 3 : 1;
    for (let m = Math.ceil(x0 / every) * every; m <= x1; m += every) g += `<text x="${Math.min(Math.max(X(m), L + 12), w - 16)}" y="${h - 6}" text-anchor="middle">${String(Math.floor(m / 12)).slice(2)}.${String(m % 12 + 1).padStart(2, '0')}</text>`;
    const cx = m => Math.min(X(m), w - R);
    const html = `<figure class="fig"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="실거래가 흐름. 아래 표에 같은 값이 있습니다.">${g}
      ${rows.map(d => `<circle cx="${X(pos(d[0]))}" cy="${Y(d[3])}" r="4" fill="#93C5FD" stroke="#fff" stroke-width="1.5"/>`).join('')}
      <polyline fill="none" stroke="#1D4ED8" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${mid.map(m => cx(m[0]) + ',' + Y(m[1])).join(' ')}"/>
      <line class="cross" y1="${T}" y2="${h - B}" stroke="#64748B" visibility="hidden"/><circle class="dot" r="5" fill="#1D4ED8" stroke="#fff" stroke-width="2" visibility="hidden"/></svg>
      <figcaption><span><i class="kd"></i>거래 한 건</span><span><i class="kl"></i>그 달의 가운데 값</span><b class="tip" aria-live="polite"></b></figcaption></figure>`;
    return { html, wire: root => {
      const svg = root.querySelector('.fig svg'); if (!svg) return;
      const move = e => { const r = svg.getBoundingClientRect(), at = (e.clientX - r.left) / r.width * w;
        const d = rows.reduce((a, b) => Math.abs(X(pos(b[0])) - at) < Math.abs(X(pos(a[0])) - at) ? b : a), x = X(pos(d[0]));
        const c = svg.querySelector('.cross'), o = svg.querySelector('.dot');
        c.setAttribute('x1', x); c.setAttribute('x2', x); o.setAttribute('cx', x); o.setAttribute('cy', Y(d[3])); c.setAttribute('visibility', 'visible'); o.setAttribute('visibility', 'visible');
        root.querySelector('.tip').textContent = `${W(d[3])}, ${ym(d[0])}.${String(d[0]).slice(6)}, ${d[2] < 0 ? '지하' : d[2] + '층'}`; };
      svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
    } };
  };
  const areasOf = c => { const n = {}; c[5].forEach(d => { const a = Math.round(d[1]); n[a] = (n[a] || 0) + 1; }); return Object.entries(n).map(([a, k]) => [+a, k]).sort((a, b) => a[0] - b[0]); };

  function finder(title, after) {
    openSheet(title, `<h2>${title === '실거래가 분석' ? '최근 거래로 가격 흐름 보기' : '부르는 값이 적정한지 보기'}</h2>
      <div class="form"><label class="fl"><span>시군구</span><select id="bCode"><option value="">고르세요</option></select></label>
      <label class="fl"><span>단지나 건물 이름, 동 이름</span><input id="bQ" type="search" placeholder="예: 래미안, 목동" autocomplete="off"></label></div>
      <div id="bList"></div><div id="bOut"></div>`);
    const show = c => {
      pickC = c; S.name = c[2] || c[3]; S.place = '';
      const as = areasOf(c); let a = as.some(v => v[0] === Math.round(S.m2)) ? Math.round(S.m2) : [...as].sort((x, y) => y[1] - x[1])[0][0];
      $('bList').innerHTML = '';
      const draw = () => {
        const code = $('bCode').value; S.m2 = a; S.area = regionType(code); S.office = c[0] === '오피스텔'; save();
        $('bOut').innerHTML = `<h3 style="font-size:16px">${esc(c[2] || '이름 없음')} <span class="sub">${esc(deals[code].u[c[1]])} ${esc(c[3])}${c[4] ? ' · ' + c[4] + '년' : ''}</span></h3>
          <label class="fl"><span>전용면적</span><select id="bM2">${as.map(v => `<option value="${v[0]}" ${v[0] === a ? 'selected' : ''}>${v[0]}㎡ (약 ${Math.round(v[0] / 3.3058)}평), 거래 ${v[1]}건</option>`).join('')}</select></label><div id="bRes"></div>`;
        $('bM2').onchange = e => { a = +e.target.value; draw(); };
        after(c, a);
      };
      draw();
    };
    const listing = () => {
      const d = deals[$('bCode').value], q = $('bQ').value.replace(/\s/g, '');
      if (!d) return;
      const hit = d.c.filter(c => !q || (c[2] + d.u[c[1]] + c[3]).replace(/\s/g, '').includes(q) || (d.u[c[1]] + c[2]).replace(/\s/g, '').includes(q)).sort((a, b) => b[5].length - a[5].length).slice(0, 30);
      $('bOut').innerHTML = '';
      $('bList').innerHTML = hit.length ? `<div class="lessons">${hit.map(c => `<button type="button" class="lesson" data-c="${d.c.indexOf(c)}"><span class="num" style="width:auto;padding:0 8px;border-radius:99px">${esc(c[0])}</span><span>${esc(c[2] || c[3])}<br><span class="sub">${esc(d.u[c[1]])} ${esc(c[3])} · 거래 ${c[5].length}건</span></span></button>`).join('')}</div>` : '<p class="note">찾는 건물이 없습니다. 최근 24개월 거래가 있는 곳만 나옵니다.</p>';
    };
    $('bList').onclick = e => { const b = e.target.closest('[data-c]'); if (b) show(deals[$('bCode').value].c[+b.dataset.c]); };
    const pickCode = async () => {
      const code = $('bCode').value; if (!code) return;
      $('bList').innerHTML = '<p class="note">거래 자료를 불러오는 중입니다.</p>'; $('bOut').innerHTML = '';
      try { deals[code] ??= await getJson(code); } catch (e) { $('bList').innerHTML = '<p class="note">거래 자료를 불러오지 못했습니다. 잠시 뒤 다시 해 보세요.</p>'; return; }
      if (!$('bCode') || $('bCode').value !== code) return;
      S.code = code; save(); listing();
    };
    $('bCode').onchange = pickCode; $('bQ').oninput = listing;
    (async () => {
      try { META ??= await getJson('meta'); } catch (e) { $('bList').innerHTML = '<p class="note">거래 자료를 불러오지 못했습니다. 인터넷 연결을 확인하세요.</p>'; return; }
      if (!$('bCode')) return;
      $('bCode').innerHTML = '<option value="">고르세요</option>' + META.regions.map(r => `<option value="${r[0]}" ${r[0] === S.code ? 'selected' : ''}>${esc(r[1])}</option>`).join('');
      if (S.code) await pickCode();
      if (pickC && deals[S.code]?.c.includes(pickC)) show(pickC);
    })();
  }
  const dealTable = rows => `<table class="tl"><tr><th>계약일</th><th>층</th><th class="n">금액</th></tr>${[...rows].reverse().map(d => `<tr><td>${ym(d[0])}.${String(d[0]).slice(6)}</td><td>${d[2] < 0 ? '지하' : d[2] + '층'} ${d[1]}㎡${d[4] ? ' (직거래)' : ''}</td><td class="n">${W(d[3])}</td></tr>`).join('')}</table>`;

  const t1 = () => finder('실거래가 분석', (c, a) => {
    const rows = near(c, a), out = $('bRes'), open = rows.filter(d => !d[4]);
    if (!rows.length) { out.innerHTML = note('거래가 없습니다.'); return; }
    const ch = chart(rows), end = rows[rows.length - 1][0], cut = n => { const y = Math.floor(end / 10000), m = Math.floor(end / 100) % 100 - n, z = y * 12 + m - 1; return (Math.floor(z / 12) * 100 + z % 12 + 1) * 100 + end % 100; };
    const now = open.filter(d => d[0] > cut(6)), old = open.filter(d => d[0] > cut(18) && d[0] <= cut(12)), per = r => median(r.map(d => d[3] / d[1]));
    const chg = now.length >= 3 && old.length >= 3 ? (per(now) / per(old) - 1) * 100 : null, hi = Math.max(...rows.map(d => d[3])), lo = Math.min(...rows.map(d => d[3]));
    out.innerHTML = ch.html + kv([['마지막 거래', `${W(rows[rows.length - 1][3])} (${ym(end)})`], ['24개월 최고 / 최저', `${W(hi)} / ${W(lo)}`],
      ['1년 전과 비교', chg === null ? '거래가 적어 비교 불가' : `${chg > 0 ? '+' : ''}${chg.toFixed(1)}%`]]) + `<h3>거래 내역</h3>${dealTable(rows.slice(-8))}${rows.length > 8 ? `<details><summary>전체 ${rows.length}건 보기</summary>${dealTable(rows)}</details>` : ''}`
      + note(`국토교통부 실거래 신고 자료, ${esc(META.asof)} 기준입니다. 비슷한 면적(10% 안팎)을 함께 봅니다. 지금 부르는 값(호가)은 자동으로 못 가져오므로 다음 기능에서 직접 넣어 비교하세요.`) + '<button type="button" class="more" data-go="2">부르는 값과 비교하기</button>';
    ch.wire(out);
  });

  const t2 = () => finder('적정 매수가', (c, a) => {
    const e = estimate(c, a), out = $('bRes');
    if (!e) { out.innerHTML = note('중개거래가 없어 적정가를 계산할 수 없습니다.'); return; }
    const lo = e.price * (1 - e.err), hi = e.price * (1 + e.err), rows = near(c, a).filter(d => !d[4] && d[2] > 0), top = Math.max(...rows.map(d => d[2]), 1);
    const last = rows.length ? rows[rows.length - 1][0] - 10000 : 0;
    const band = [['저층', 0, 1 / 3], ['중층', 1 / 3, 2 / 3], ['고층', 2 / 3, 1]].map(([n, p, q]) => [n, Math.floor(top * p) + 1, Math.floor(top * q), rows.filter(d => d[0] > last && d[2] > Math.floor(top * p) && d[2] <= Math.floor(top * q))]).filter(b => b[2] >= b[1]);
    out.innerHTML = kv([['추정 시세', W(Math.round(e.price / 100) * 100), 'sum'], ['적정 범위', `${W(Math.round(lo / 100) * 100)} ~ ${W(Math.round(hi / 100) * 100)}`]])
      + `<div class="form" style="margin-top:14px"><label class="fl"><span>부르는 값 (호가)</span><span class="fi"><input id="ask" type="number" inputmode="numeric" min="0" placeholder="예: 85000"><i>만원</i></span><small id="askH"></small></label></div><div id="askR" role="status"></div>
      <h3>층별 최근 1년 거래</h3><table class="tl"><tr><th>층</th><th>거래</th><th class="n">가운데 값</th></tr>${band.map(b => `<tr><td>${b[0]} (${b[1]}~${b[2]}층)</td><td>${b[3].length}건</td><td class="n">${b[3].length ? W(Math.round(median(b[3].map(d => d[3])))) : '거래 없음'}</td></tr>`).join('')}</table>`
      + note(`최근 중개거래 ${e.n}건(마지막 ${ym(e.last)})으로 계산했습니다. 이 방법을 지난 거래로 시험하면 보통 ${(e.err * 100).toFixed(0)}% 정도 빗나가고, 10번 중 1번은 ${(e.bad * 100).toFixed(0)}% 넘게 빗나갔습니다. 수리 상태, 향, 동은 반영되지 않습니다.`);
    $('ask').oninput = () => {
      const v = +$('ask').value; $('askH').textContent = v ? W(v) : ''; if (!v) { $('askR').innerHTML = ''; return; }
      S.price = v; save();
      const p = (v / e.price - 1) * 100, t = v > hi ? ['v2', '비싼 편'] : v < lo ? ['v1', '싼 편, 이유 확인'] : ['v0', '적정 범위'];
      $('askR').innerHTML = `<p class="para"><span class="badge ${t[0]}">${t[1]}</span> 추정 시세보다 ${Math.abs(p).toFixed(1)}% ${p >= 0 ? '비쌉니다' : '쌉니다'}. ${v > hi ? `적정 범위 위쪽 끝까지 ${W(Math.round(v - hi))} 깎아야 합니다.` : v < lo ? '급매인지, 하자나 세입자 문제가 있는지 물어보세요.' : ''}</p><button type="button" class="more" data-go="4">이 값으로 총비용 계산</button>`;
    };
  });

  /* ---------- 3 대출 ---------- */
  const loanIn = () => ({ price: S.price * MAN, area: S.area, who: S.who, income: S.income * MAN, debt: S.debt * MAN, rate: +S.rate, years: +S.years, product: S.product });
  const t3 = () => {
    openSheet('대출 계산', `<h2>얼마까지 빌리고, 매달 얼마를 낼까</h2><div class="form">${num('price', '집값')}${sel('area', '지역', AREA)}${sel('who', '내 상황', WHO)}${num('income', '1년 소득 (세금 떼기 전, 부부 합산 가능)')}${num('debt', '다른 대출 1년 상환액')}
      ${num('rate', '대출 금리', '%', '0.1')}${num('years', '갚는 기간', '년', '1')}${sel('product', '금리 방식', Object.keys(RULES.product).map(k => [k, k]))}${num('loan', '빌리려는 돈')}</div><div data-out></div>`);
    wire(() => {
      const l = limit(loanIn()), want = S.loan * MAN, ways = [['매달 같은 돈 (원리금균등)', 'level'], ['원금을 똑같이 (원금균등)', 'equal'], ['이자만 내다 만기에 원금', 'bullet']];
      const why = l.max === 0 ? '' : l.max === l.cap ? '집값에 따른 상한' : l.max === l.ltv ? '집값 비율(LTV)' : '소득(DSR)';
      return `<h3>빌릴 수 있는 돈</h3>${kv([[`집값의 ${l.ltvPct}% (LTV)`, won(l.ltv)], [`소득으로 갚을 수 있는 만큼 (DSR ${RULES.dsr}%)`, won(l.dsr)], ['집값에 따른 상한', l.cap === Infinity ? '없음' : won(l.cap)], ['예상 한도', won(l.max), 'sum']])}
        ${l.max === 0 ? note(l.ltvPct ? '입력한 소득과 상환액으로는 한도가 나오지 않습니다.' : '수도권에서 집을 한 채 더 사려는 경우에는 구입 대출이 나오지 않습니다.') : note(`${why} 때문에 여기까지입니다.${want > l.max ? ` <b>빌리려는 돈이 한도보다 ${won(want - l.max)} 많습니다.</b>` : ''}`)}
        <h3>${won(want)}을 ${l.years}년 빌리면</h3><table class="tl"><tr><th>갚는 방법</th><th class="n">첫 달</th><th class="n">총이자</th></tr>${ways.map(([t, h]) => { const p = pay(want, +S.rate, l.years, h); return `<tr><td>${t}</td><td class="n">${won(p.first)}</td><td class="n">${won(p.interest)}</td></tr>`; }).join('')}</table>
        ${+S.years > l.years ? note(`수도권과 규제지역은 최장 ${l.years}년이라 ${l.years}년으로 계산했습니다.`) : ''}
        ${note(`${RULES.asof} 확인 기준입니다. 소득 심사에는 실제 금리에 ${(l.rate - S.rate).toFixed(2)}%p를 더합니다. 은행은 KB시세나 감정가로 계산하고 빌라는 세입자 몫을 빼기도 해서 실제 한도는 더 적을 수 있습니다. 공매도 낙찰가 기준으로 같은 규제를 받습니다.`)}`;
    });
  };

  /* ---------- 4 총비용 ---------- */
  const costs = () => {
    const price = S.price * MAN, take = S.auction ? S.take * MAN : 0, tax = taxOf({ price: price + take, m2: +S.m2, homes: +S.homes, reg: S.area === 'reg', first: S.who === 'first', office: S.office });
    const broker = S.auction ? 0 : fee(price, S.office) * 1.1, st = S.auction ? 0 : stamp(price);
    const rows = [[S.auction ? '낙찰가' : '집값', price], ...(take ? [['떠안을 보증금', take]] : []), ['취득세', tax.acq], ['지방교육세', tax.edu], ...(tax.farm ? [['농어촌특별세', tax.farm]] : []),
      ...(S.auction ? [] : [['중개보수 (상한, 부가세 포함)', broker], ['인지세', st]]), ['법무사와 채권', S.etc * MAN], [S.auction ? '이사와 내보내는 비용' : '이사', S.move * MAN], ['수리', S.fix * MAN]];
    return { price, take, tax, rows, total: rows.reduce((a, r) => a + r[1], 0) };
  };
  const t4 = () => {
    openSheet('총비용', `<h2>집값 말고 더 드는 돈까지</h2><div class="form">${num('price', '집값 또는 낙찰가')}${num('m2', '전용면적', '㎡')}${sel('area', '지역', AREA)}${sel('homes', '이 집을 사면 몇 채가 되나요', [[1, '1채 (팔고 이사하는 경우 포함)'], [2, '2채'], [3, '3채'], [4, '4채 이상']])}${sel('who', '내 상황', WHO)}
      ${num('etc', '법무사, 채권 할인')}${num('move', '이사 (공매면 내보내는 비용 포함)')}${num('fix', '수리')}${num('take', '떠안을 보증금 (공매만)')}</div>${box('auction', '공매나 경매로 산다 (중개보수 없음)')}${box('office', '오피스텔이다')}<div data-out></div>`);
    wire(() => { const c = costs(), more = c.total - c.price;
      return `${S.auction && S.unk ? note(`<b>${esc(S.name)}</b>: 공고만으로는 떠안을 보증금을 다 알 수 없는 집입니다. 실제로는 더 들 수 있습니다.`) : ''}<h3>전체 비용</h3>${kv([...c.rows.map(r => [r[0], won(r[1])]), ['총비용', won(c.total), 'sum'], ['집값 말고 더 드는 돈', won(more)]])}
        ${note(`취득세율 ${c.tax.rate}%${c.tax.cut ? `, 생애 처음 감면 ${won(c.tax.cut)} 뺌` : ''}. ${RULES.asof} 확인 기준입니다.${S.who === 'first' && +S.homes > 1 ? ' 2채 이상이면 생애 처음 감면을 받을 수 없습니다.' : ''}${S.who === 'multi' && +S.homes === 1 ? ' 한 채 더 사는 경우라면 위에서 2채 이상을 고르세요.' : ''} 법무사, 이사 비용은 예시 금액이니 견적을 받아 고치세요. 공시가격이 낮은 집, 상속, 분양권, 일시적 2주택은 세율이 다를 수 있습니다.`)}<button type="button" class="more" data-go="10">산 뒤 자금 흐름 보기</button>`; });
  };

  /* ---------- 5, 7 후보 비교 ---------- */
  const candTable = kind => S.cands.length ? `<table class="tl"><tr><th>후보</th><th class="n">${kind === 'go' ? '편도' : '한 달'}</th><th class="n">${kind === 'go' ? '한 달 왕복' : '10년'}</th><th></th></tr>${S.cands.map((c, i) => ({ c, i })).sort((a, b) => (kind === 'go' ? (a.c.min || 1e9) - (b.c.min || 1e9) : (a.c.fee || 1e9) - (b.c.fee || 1e9))).map(({ c, i }) =>
      `<tr><td>${esc(c.name)}${c.m2 ? ` ${c.m2}㎡` : ''}</td><td class="n">${kind === 'go' ? (c.min ? c.min + '분' : '-') : (c.fee ? won(c.fee * MAN) : '-')}</td><td class="n">${kind === 'go' ? (c.min ? Math.round(c.min * 2 * 21 / 60) + '시간' : '-') : (c.fee ? won(c.fee * 120 * MAN) : '-')}</td><td class="n"><button type="button" class="x" data-del="${i}" aria-label="${esc(c.name)} 지우기">지우기</button></td></tr>`).join('')}</table>` : note('아직 넣은 후보가 없습니다.');
  const wireCands = (kind, fields) => {
    const root = $('dlg'), paint = () => { root.querySelector('[data-out]').innerHTML = candTable(kind); };
    $('cAdd').onclick = () => {
      const name = $('cName').value.trim(); if (!name) { $('cName').focus(); return; }
      let c = S.cands.find(v => v.name === name); if (!c) S.cands.push(c = { name });
      fields(c); save(); paint();
    };
    root.querySelector('[data-out]').onclick = e => { const b = e.target.closest('[data-del]'); if (b) { S.cands.splice(+b.dataset.del, 1); save(); paint(); } };
    paint();
  };
  const t5 = () => {
    openSheet('출퇴근 시간', `<h2>직장까지 얼마나 걸릴까</h2><div class="form"><label class="fl"><span>직장 주소나 역 이름</span><input id="cWork" value="${esc(S.work)}" placeholder="예: 강남역"></label>
      <label class="fl"><span>후보 집 주소나 단지 이름</span><input id="cName" list="cL" value="${esc(S.name || '')}" placeholder="예: 목동 신시가지 7단지"><datalist id="cL">${S.cands.map(c => `<option>${esc(c.name)}</option>`).join('')}</datalist></label></div>
      <div class="links" style="margin:12px 0"><a id="gGo" href="#" target="_blank" rel="noopener noreferrer">구글 지도로 대중교통 시간 보기</a></div>
      <div class="form"><label class="fl"><span>확인한 편도 시간</span><span class="fi"><input id="cMin" type="number" inputmode="numeric" min="0"><i>분</i></span></label></div><button type="button" class="more" id="cAdd">후보에 저장</button><h3>후보 비교</h3><div data-out></div>
      ${note('길찾기는 구글 지도가 하고, 두 주소는 버튼을 누를 때만 구글로 전달됩니다. 출근 시간대로 바꿔서 확인하세요. 한 달은 21일 출근으로 계산합니다.')}`);
    $('cWork').oninput = () => { S.work = $('cWork').value; save(); };
    $('gGo').onclick = e => { const a = $('cName').value.trim(), b = $('cWork').value.trim(); if (!a || !b) { e.preventDefault(); (b ? $('cName') : $('cWork')).focus(); return; }
      e.currentTarget.href = 'https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=' + encodeURIComponent(a) + '&destination=' + encodeURIComponent(b); };
    wireCands('go', c => { const m = +$('cMin').value; if (m) c.min = m; });
  };
  /* 단지 관리비: [이름, 동, 지번, 세대수, 준공, 난방, 전용면적 합, [인건비, 경비, 청소, 승강기, 수선·안전, 나머지], 그 밖의 사용료, 장기수선충당금,
     여름, 겨울]. 계절 칸은 [난방, 온수, 가스, 전기, 수도]마다 공용, 세대 순서다. 금액은 단지 전체의 한 달 합계(원) */
  const feeOf = (c, m2) => {
    const k = c[6] ? m2 / c[6] : 1 / c[3], add = a => a.reduce((x, y) => x + y, 0), pair = (z, i) => z ? (z[i * 2] + z[i * 2 + 1]) * k : null;
    const mean = i => { const v = [pair(c[10], i), pair(c[11], i)].filter(x => x !== null); return v.length ? add(v) / v.length : 0; };
    const use = z => z ? add(z) * k : null, common = c[7].map(v => v * k), etc = c[8] * k, ltc = c[9] === null ? null : c[9] * k;
    const base = add(common) + etc + (ltc || 0), elec = mean(3), rest = mean(0) + mean(1) + mean(2) + mean(4);
    // 세대가 쓴 요금이 단지 합계에 없으면 따로 내는 집이다. 세대 몫을 공용 칸에 몰아 신고한 단지가 있어, 한 집당 금액이 크면 들어 있는 것으로 본다
    const seen = (i, min) => [c[10], c[11]].some(z => z && (z[i * 2 + 1] > 0 || z[i * 2] / c[3] >= min));
    const apart = [['전기', seen(3, 20000)], ['수도', seen(4, 5000)], [c[5] === '개별난방' ? '가스(난방)' : '난방', seen(0, 10000) || seen(1, 10000) || seen(2, 10000)]].filter(v => !v[1]).map(v => v[0]);
    return { common, etc, ltc, elec, rest, base, summer: c[10] ? base + use(c[10]) : null, winter: c[11] ? base + use(c[11]) : null, total: base + elec + rest, apart, unit: c[6] ? add(c[7]) / c[6] : null };
  };
  const t7 = () => {
    const f = [['f1', '일반관리비 (경비, 청소 포함)'], ['f2', '전기'], ['f3', '수도, 난방, 온수'], ['f4', '장기수선충당금과 기타']];
    openSheet('관리비', `<h2>한 달 관리비와 10년 유지비</h2><div class="form"><label class="fl"><span>시군구</span><select id="kCode"><option value="">고르세요</option></select></label>
      <label class="fl"><span>단지 이름이나 동 이름</span><input id="kQ" type="search" placeholder="예: 목동, 우성" autocomplete="off"></label></div><div id="kList" role="status"></div><div id="kOut"></div>
      <h3>고지서 금액 넣고 비교하기</h3><p class="note">단지를 고르면 아래 칸이 자동으로 채워집니다. 고지서가 있으면 그 금액으로 고치세요.</p>
      <div class="form"><label class="fl"><span>이름</span><input id="cName" value="${esc(S.name || '')}"></label><label class="fl"><span>전용면적</span><span class="fi"><input id="cM2" type="number" min="0" value="${S.m2}"><i>㎡</i></span></label>
      ${f.map(v => `<label class="fl"><span>${v[1]}</span><span class="fi"><input id="${v[0]}" type="number" inputmode="decimal" min="0" step="any"><i>만원</i></span></label>`).join('')}</div><p class="para" id="fSum" role="status"></p><button type="button" class="more" id="cAdd">후보에 저장</button><h3>후보 비교</h3><div data-out></div>
      <div class="links">${link('https://www.k-apt.go.kr', '공동주택관리정보(K-apt) 열기')}</div>${note('관리비를 공개하는 아파트 단지만 나옵니다. 빌라와 작은 단지는 공개 자료가 없어 집주인에게 고지서를 달라고 해야 합니다.')}`);
    const sum = () => f.reduce((a, v) => a + (+$(v[0]).value || 0), 0);
    const show = () => { const s = sum(), m = +$('cM2').value; $('fSum').textContent = s ? `한 달 ${won(s * MAN)}, 1년 ${won(s * 12 * MAN)}, 10년 ${won(s * 120 * MAN)}${m ? `. 1㎡에 ${Math.round(s * MAN / m).toLocaleString()}원` : ''}` : ''; };
    let cur = null, data = null;
    const draw = () => {
      if (!cur) return;
      const m2 = +$('cM2').value || 84, r = feeOf(cur, m2), w = v => v < 100 * MAN ? `${(v / MAN).toFixed(1)}만원` : won(v), mon = y => `${y.slice(0, 4)}년 ${+y.slice(4)}월`;
      const units = data.c.filter(c => c[6]).map(c => feeOf(c, 84).unit), mid = units.length >= 10 ? median(units) : null, gap = mid && r.unit ? Math.round((r.unit / mid - 1) * 100) : null;
      const odd = r.unit !== null && mid && (r.unit > mid * 3 || r.unit < mid / 3);
      $('kOut').innerHTML = `<h3 style="font-size:16px">${esc(cur[0])} <span class="sub">${esc(cur[1])} ${esc(cur[2])} · ${cur[3].toLocaleString()}세대${cur[4] ? ' · ' + cur[4] + '년' : ''}${cur[5] ? ' · ' + esc(cur[5]) : ''}</span></h3>
        <h3>${cur[6] ? `전용 ${m2}㎡라면 한 달에` : '한 집 평균으로 한 달에'}</h3>${kv([...['인건비', '경비', '청소', '승강기', '수선과 안전점검', '나머지 공용관리비'].map((n, i) => [n, w(r.common[i])]).filter((v, i) => r.common[i] >= 500), ...(r.etc >= 500 ? [['폐기물, 보험 등', w(r.etc)]] : []),
          ['장기수선충당금', r.ltc === null ? '자료 없음' : w(r.ltc)], ['전기, 수도, 난방 (평균)', w(r.elec + r.rest)], ['한 달 평균', w(r.total), 'sum'], ...(r.summer !== null ? [[`여름 (${mon(data.ym[0])})`, w(r.summer)]] : []), ...(r.winter !== null ? [[`겨울 (${mon(data.ym[1])})`, w(r.winter)]] : []), ['10년이면', won(r.total * 120)]])}
        ${odd ? note('<b>같은 지역 단지와 차이가 너무 큽니다.</b> 단지가 잘못 신고했을 수 있으니 고지서로 확인하세요.') : gap !== null ? `<p class="para"><span class="badge ${gap > 15 ? 'v2' : gap < -15 ? 'v0' : 'v1'}">${gap > 15 ? '비싼 편' : gap < -15 ? '싼 편' : '보통'}</span> 공용관리비가 같은 지역 단지 ${units.length}곳의 가운데 값${gap ? `보다 ${Math.abs(gap)}% ${gap > 0 ? '비쌉니다' : '쌉니다'}` : '과 같습니다'}.</p>` : ''}
        ${r.apart.length ? note(`<b>${r.apart.join(', ')} 요금은 이 금액에 없습니다.</b> 단지가 공개한 합계에 각 집이 쓴 요금이 없어, 집마다 따로 낼 가능성이 큽니다.`) : ''}
        ${note(`단지 전체 금액을 ${cur[6] ? '전용면적 비율로' : '세대수로'} 나눈 어림값입니다. 실제로는 쓴 양과 단지의 계산 방식에 따라 다릅니다.${cur[6] ? '' : ' 이 단지는 면적 자료가 맞지 않아 면적은 반영하지 못했습니다.'} 장기수선충당금은 집주인이 내는 돈입니다.`)}`;
      const put = (id, v) => { $(id).value = +(v / MAN).toFixed(1); };
      put('f1', r.common.reduce((a, b) => a + b, 0)); put('f2', r.elec); put('f3', r.rest); put('f4', (r.ltc || 0) + r.etc); show();
    };
    const pick = c => { cur = c; $('kList').innerHTML = ''; $('cName').value = S.name = c[0]; save(); draw(); };
    const listing = () => {
      if (!data) return;
      const q = $('kQ').value.replace(/\s/g, ''), hit = data.c.filter(c => !q || (c[0] + c[1] + c[2]).replace(/\s/g, '').includes(q) || (c[1] + c[0]).replace(/\s/g, '').includes(q));
      cur = null; $('kOut').innerHTML = '';
      $('kList').innerHTML = (hit.length ? `<div class="lessons">${hit.slice(0, 30).map(c => `<button type="button" class="lesson" data-c="${data.c.indexOf(c)}"><span>${esc(c[0])}<br><span class="sub">${esc(c[1])} ${esc(c[2])} · ${c[3].toLocaleString()}세대</span></span></button>`).join('')}</div>${hit.length > 30 ? note(`${hit.length}곳 가운데 30곳만 보입니다. 이름을 더 적어 보세요.`) : ''}` : note('찾는 단지가 없습니다. 관리비를 공개하지 않는 단지일 수 있습니다.'))
        + (data.c.length < data.all * 0.8 ? note(`이 지역 ${data.all}단지 가운데 ${data.c.length}단지의 자료가 들어와 있습니다. 나머지는 매일 새벽에 채워집니다.`) : '');
    };
    $('kList').onclick = e => { const b = e.target.closest('[data-c]'); if (b) pick(data.c[+b.dataset.c]); };
    $('kQ').oninput = listing;
    const pickCode = async spot => {
      const code = $('kCode').value; data = cur = null; $('kOut').innerHTML = ''; if (!code) { $('kList').innerHTML = ''; return; }
      $('kList').innerHTML = note('관리비 자료를 불러오는 중입니다.');
      let d; try { d = await getJson('fee' + code); } catch (e) { if ($('kCode')?.value === code) $('kList').innerHTML = note(e.message === '404' ? '이 지역은 아직 자료를 모으는 중입니다. 매일 새벽에 채워집니다.' : '관리비 자료를 불러오지 못했습니다. 잠시 뒤 다시 해 보세요.'); return; }
      if ($('kCode')?.value !== code) return;
      data = d;
      const same = spot && d.c.find(c => c[2] === spot[1] && c[1].split(' ').pop() === spot[0]);
      if (same) pick(same); else listing();
    };
    $('kCode').onchange = () => { S.code = $('kCode').value; S.place = ''; save(); pickCode(); };
    [...f.map(v => v[0])].forEach(i => $(i).oninput = show); $('cM2').oninput = () => { cur ? draw() : show(); };
    wireCands('fee', c => { const s = sum(); if (s) c.fee = +s.toFixed(1); if (+$('cM2').value) c.m2 = +$('cM2').value; });
    (async () => {
      try { META ??= await getJson('meta'); } catch (e) { if ($('kList')) $('kList').innerHTML = note('자료를 불러오지 못했습니다. 인터넷 연결을 확인하세요.'); return; }
      if (!$('kCode')) return;
      const code = S.place ? META.regions.find(r => r[1] === S.place)?.[0] : S.code;
      $('kCode').innerHTML = '<option value="">고르세요</option>' + META.regions.map(r => `<option value="${r[0]}" ${r[0] === code ? 'selected' : ''}>${esc(r[1])}</option>`).join('');
      // 공매 물건이나 실거래가에서 보던 건물이면 지번으로 바로 찾는다
      const at = S.place ? String(S.name).match(/(\S+[동읍면리가로])\s+(산?\d+(?:-\d+)?)/)?.slice(1) : pickC && deals[code]?.c.includes(pickC) ? [deals[code].u[pickC[1]].split(' ').pop(), pickC[3]] : null;
      if (code) pickCode(at);
    })();
  };

  /* ---------- 6 개발 호재 ---------- */
  const STAGES = {
    '재건축·재개발': [['정비구역 지정', '이제 시작입니다. 중간에 멈추거나 해제되는 곳이 많습니다.', 0], ['추진위원회·조합 설립', '주민 동의를 모은 단계입니다. 다툼과 사업비 문제로 늦어질 수 있습니다.', 0], ['사업시행계획 인가', '무엇을 지을지 정해졌습니다. 내가 더 낼 돈은 아직 확정이 아닙니다.', 1], ['관리처분계획 인가', '내 몫과 더 낼 돈이 정해집니다. 사업이 멈출 가능성이 크게 줄어듭니다.', 1], ['이주·철거', '공사 직전입니다. 공사비 인상 분쟁을 확인하세요.', 2], ['착공', '짓고 있습니다. 준공 날짜와 추가 분담금을 확인하세요.', 2]],
    '지하철·철도': [['정치인 공약·건의', '계획이 아닙니다. 집값에 넣어 계산하지 마세요.', 0], ['국가철도망·도시철도망 계획 반영', '후보에 오른 단계입니다. 타당성 조사에서 떨어질 수 있습니다.', 0], ['예비타당성 조사 통과', '돈을 들일 가치가 있다고 인정받았습니다. 역 위치는 바뀔 수 있습니다.', 1], ['기본계획·실시설계', '노선과 역 위치가 정해집니다. 개통은 아직 몇 년 뒤입니다.', 1], ['착공', '공사 중입니다. 개통은 발표보다 늦어지는 일이 잦습니다.', 2], ['개통', '이미 집값에 반영됐을 가능성이 큽니다.', 2]] };
  const t6 = () => {
    openSheet('개발 호재', `<h2>그 호재, 어디까지 진행됐을까</h2><div class="form"><label class="fl"><span>동네나 단지</span><input id="dWhere" value="${esc(S.name || '')}" placeholder="예: 상계동 주공 5단지"></label><label class="fl"><span>종류</span><select id="dKind">${Object.keys(STAGES).map(k => `<option>${k}</option>`).join('')}</select></label><label class="fl"><span>지금 단계</span><select id="dStep"></select></label></div>
      <div id="dOut" role="status"></div><h3>단계를 직접 확인하는 곳</h3><div class="links">${link('https://cleanup.seoul.go.kr', '서울 정비사업 정보몽땅')}${link('https://www.eum.go.kr', '토지이음 (도시계획)')}</div><div class="links">${link('https://www.molit.go.kr', '국토교통부 (철도 계획)')}${link('https://www.gg.go.kr', '경기도청')}</div><div id="dAsk"></div>${note('중개사 말이나 현수막이 아니라 고시문으로 단계를 확인하세요.')}`);
    const steps = () => { $('dStep').innerHTML = STAGES[$('dKind').value].map((s, i) => `<option value="${i}">${s[0]}</option>`).join(''); show(); };
    const show = () => { const s = STAGES[$('dKind').value], i = +$('dStep').value, t = s[i], lab = [['v2', '불확실'], ['v1', '절반쯤'], ['v0', '확실한 편']][t[2]];
      $('dOut').innerHTML = `<p class="para"><span class="badge ${lab[0]}">${lab[1]}</span> ${esc(t[1])}</p>${i + 1 < s.length ? `<p class="note">남은 단계: ${s.slice(i + 1).map(v => esc(v[0])).join(' → ')}</p>` : ''}`;
      $('dAsk').innerHTML = copyBtn('클로드에게 물어볼 문장 복사', `${$('dWhere').value || '(동네나 단지 이름)'} 주변의 ${$('dKind').value} 계획을 조사해줘. 고시문이나 지자체, 국토교통부 발표 같은 공식 자료만 근거로 쓰고, 계획마다 지금 단계, 마지막 발표 날짜, 남은 단계, 무산되거나 늦어질 위험, 출처 링크를 표로 정리해줘. 확인하지 못한 것은 모른다고 써줘.`); };
    $('dKind').onchange = steps; $('dStep').onchange = show; $('dWhere').oninput = show; steps();
  };

  /* ---------- 8 등기부 ---------- */
  const t8 = () => {
    openSheet('등기부 검토', `<h2>등기부등본 글자를 붙여 넣으세요</h2><p class="note">인터넷등기소에서 받은 PDF를 열고 전체 선택, 복사해서 붙여 넣으면 됩니다. 내용은 이 기기 밖으로 나가지 않고 저장도 하지 않습니다.</p>
      <label class="fl"><span>등기부 내용</span><textarea id="rTxt" rows="7" placeholder="【 갑 구 】 ..."></textarea></label><div class="form">${num('price', '집값')}</div><div id="rOut" role="status"></div><div class="links">${link('https://www.iros.go.kr', '인터넷등기소 열기')}</div>
      ${copyBtn('클로드에게 물어볼 문장 복사', '첨부한 등기부등본을 검토해줘. 갑구와 을구에서 지금 살아 있는 권리만 골라 접수 날짜 순서로 표를 만들고, 채권최고액 합계, 위험한 권리, 잔금 전에 말소돼야 할 것, 계약서에 넣을 특약을 정리해줘. 글자가 안 보이거나 확실하지 않은 것은 그렇다고 써줘.')}`);
    const show = () => {
      const v = $('rTxt').value; if (!v.trim()) { $('rOut').innerHTML = ''; return; }
      const r = readRegistry(v), price = S.price * MAN;
      if (!r.count) { $('rOut').innerHTML = note('등기 내용을 읽지 못했습니다. 갑구와 을구가 모두 들어가게 복사했는지 확인하세요. 사진이면 아래 문장을 복사해 클로드에게 사진과 함께 물어보세요.'); return; }
      const bad = r.live.filter(e => e.level === 2);
      $('rOut').innerHTML = `<p class="para"><span class="badge ${bad.length ? 'v2' : r.live.length ? 'v1' : 'v0'}">${bad.length ? `위험 ${bad.length}건` : r.live.length ? '확인 필요' : '살아 있는 위험 권리 없음'}</span> 등기 ${r.count}건을 읽었고, 말소된 ${r.dead}건은 뺐습니다.</p>
        ${r.live.length ? `<table class="tl"><tr><th>순위</th><th>권리</th><th class="n">금액</th></tr>${r.live.map(e => `<tr class="${e.level === 2 ? 'old' : ''}"><td>${e.sec ? e.sec + '구 ' : ''}${esc(e.no)}<br>${esc(e.date)}</td><td>${esc(e.kind)}<br><span class="sub">${esc(e.why)}</span></td><td class="n">${e.amount ? won(e.amount) : ''}</td></tr>`).join('')}</table>` : ''}
        ${r.sum ? kv([['적힌 금액 합계', won(r.sum), 'sum'], ...(price ? [['집값과 비교', Math.round(r.sum / price * 100) + '%']] : [])]) : ''}
        ${note('글자만 보고 고른 결과라 빠뜨릴 수 있습니다. 세금 체납, 확정일자만 받은 세입자는 등기부에 나오지 않습니다. 계약 직전과 잔금 직전에 새로 떼어 다시 확인하세요.')}`;
    };
    $('rTxt').oninput = show;
    $('dlg').querySelector('[data-k=price]').oninput = e => { S.price = Math.max(0, +e.target.value || 0); save(); $('dlg').querySelector('[data-h=price]').textContent = W(S.price); show(); };
  };

  /* ---------- 9 계약서 ---------- */
  const t9 = () => {
    openSheet('계약서 검토', `<h2>매매계약서에 빠진 것 찾기</h2><p class="note">계약서 글자를 붙여 넣으면 꼭 있어야 할 내용과 조심할 말을 찾습니다. 내용은 이 기기 밖으로 나가지 않고 저장도 하지 않습니다. 붙여 넣지 않아도 아래 목록을 점검표로 쓸 수 있습니다.</p>
      <label class="fl"><span>계약서 내용</span><textarea id="kTxt" rows="7"></textarea></label><div id="kOut" role="status"></div>
      ${copyBtn('클로드에게 물어볼 문장 복사', '첨부한 부동산 매매계약서를 집을 사는 사람 입장에서 검토해줘. 계약금, 중도금, 잔금 금액과 날짜가 맞는지, 위약금과 해제 조건, 근저당 말소, 대출 거절 때 계약금 반환, 하자 책임, 나에게 불리한 특약을 항목별로 정리하고, 고쳐 달라고 할 문장을 써줘. 확실하지 않은 것은 그렇다고 써줘.')}`);
    const show = () => {
      const v = $('kTxt').value, r = readContract(v), has = v.trim().length > 0, miss = r.clauses.filter(c => !c.ok);
      $('kOut').innerHTML = `${has ? `<p class="para"><span class="badge ${miss.length || r.traps.length ? 'v1' : 'v0'}">${miss.length ? `안 보이는 항목 ${miss.length}개` : '필요한 항목이 모두 보임'}</span></p>` : ''}
        ${r.traps.length && has ? `<h3>조심할 말</h3><ul>${r.traps.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        <h3>${has ? '항목별 결과' : '계약서에 있어야 할 것'}</h3>${r.clauses.map(c => `<div class="cl"><b>${has ? (c.ok ? '✓ 있음' : '! 안 보임') + ' · ' : ''}${esc(c.name)}</b>${!has || !c.ok ? `<div class="sub">${esc(has ? c.why : '')} ${c.fix ? '넣을 문장: ' + esc(c.fix) : ''}</div>` : ''}</div>`).join('')}
        ${miss.some(c => c.fix) ? copyBtn(has ? '빠진 특약 문장 모두 복사' : '특약 문장 모두 복사', miss.filter(c => c.fix).map((c, i) => `${i + 1}. ${c.fix}`).join('\n')) : ''}
        ${note('낱말이 있는지만 봅니다. "있음"이라도 내용이 불리할 수 있으니 직접 읽으세요. 큰돈이 걸린 계약은 서명 전에 법무사나 변호사에게 보여 주세요.')}`;
    };
    $('kTxt').oninput = show; show();
  };

  /* ---------- 10 자금 시뮬레이션 ---------- */
  const t10 = () => {
    openSheet('자금 시뮬레이션', `<h2>금리가 오르고 집값이 내리면</h2><div class="form">${num('price', '집값')}${num('loan', '빌린 돈')}${num('rate', '대출 금리', '%', '0.1')}${num('years', '갚는 기간', '년', '1')}${num('income', '1년 소득')}${num('hold', '몇 년 뒤 팔까', '년', '1')}</div><div data-out></div>`);
    wire(() => {
      const c = costs(), loan = S.loan * MAN, y = +S.years || 1, k = Math.max(1, Math.min(+S.hold || 1, 50)), m = pay(loan, +S.rate, y).first, left = balance(loan, +S.rate, y, k * 12);
      const interest = m * Math.min(k, y) * 12 - (loan - left), own = c.total - loan, inc = S.income * MAN;
      const rows = [-20, -10, 0, 10, 20].map(p => { const sale = (c.price + c.take) * (1 + p / 100); return { p, gain: sale - c.total - interest - fee(sale, S.office) * 1.1, cash: sale - left }; });
      const big = Math.max(...rows.map(r => Math.abs(r.gain)), 1);
      return `<h3>금리가 오르면 매달 낼 돈</h3><table class="tl"><tr><th>금리</th><th class="n">매달</th><th class="n">소득에서 차지</th></tr>${[0, 1, 2, 3].map(a => { const v = pay(loan, +S.rate + a, y).first; return `<tr><td>${(+S.rate + a).toFixed(1)}%${a ? ` (+${a}%p)` : ' (지금)'}</td><td class="n">${won(v)}</td><td class="n">${inc ? Math.round(v * 12 / inc * 100) + '%' : '-'}</td></tr>`; }).join('')}</table>
        <h3>${k}년 뒤 집값에 따른 손익</h3><div class="gain">${rows.map(r => `<div class="g"><span>${r.p > 0 ? '+' : ''}${r.p}%</span><span class="gb"><i class="${r.gain < 0 ? 'neg' : 'pos'}" style="width:${Math.abs(r.gain) / big * 50}%"></i></span><b>${r.gain < 0 ? '-' : '+'}${won(Math.abs(r.gain))}</b></div>`).join('')}</div>
        ${kv([['처음에 내 돈', own < 0 ? '0원' : won(own)], [`${k}년 동안 낸 이자`, won(interest)], ['그때 남은 대출', won(left)], ['집값이 20% 내리면 팔고 남는 돈', (rows[0].cash < 0 ? '-' : '') + won(Math.abs(rows[0].cash)), rows[0].cash < 0 ? 'sum' : '']])}
        ${own < 0 ? note('<b>빌린 돈이 총비용보다 많습니다.</b> 집값과 대출을 확인하세요.') : ''}
        ${note('손익은 판 값에서 총비용, 낸 이자, 팔 때 중개보수를 뺀 것입니다. 양도세, 재산세, 관리비, 그동안 아낀 월세는 넣지 않았습니다. 집값 변화는 예측이 아니라 가정입니다.' + (S.auction ? ' 공매는 낙찰가와 떠안을 보증금을 더한 값을 집값으로 보았습니다.' : ''))}`;
    });
  };

  /* ---------- 첫 화면 ---------- */
  const TOOLS = [['실거래가 분석', '최근 24개월 거래와 가격 흐름', t1], ['적정 매수가', '부르는 값이 비싼지 판단', t2], ['대출 계산', '한도와 매달 갚을 돈', t3], ['총비용', '취득세, 중개보수까지 전부', t4], ['출퇴근 시간', '직장까지 걸리는 시간 비교', t5],
    ['개발 호재', '계획이 어디까지 왔는지', t6], ['관리비', '단지를 고르면 한 달 금액 자동 계산', t7], ['등기부 검토', '붙여 넣으면 위험한 권리 찾기', t8], ['계약서 검토', '빠진 조항과 조심할 말 찾기', t9], ['자금 시뮬레이션', '금리 상승, 집값 하락 대비', t10]];
  const regionType = code => !code ? S.area : code.startsWith('11') || RULES.regulated.includes(code) ? 'reg' : /^(28|41)/.test(code) ? 'cap' : 'loc';
  const NAMES = '수원 장안구,수원 팔달구,수원 영통구,성남 수정구,성남 중원구,성남 분당구,안양 동안구,광명시,과천시,구리시,의왕시,하남시,용인 기흥구,용인 수지구,화성 동탄구'.split(',');
  // 공매 물건에서 넘어올 때 값을 채운다
  const fromItem = x => {
    Object.assign(S, { price: Math.round((x.p || 0) / MAN), m2: x.m2 || S.m2, auction: true, take: Math.round((x.b || x.bk || 0) / MAN), office: x.kind === '오피스텔', name: x.map, unk: x.b == null || (x.chk || []).some(c => c.includes('인수 부담 안내')),
      loan: Math.min(S.loan, Math.round((x.p || 0) / MAN * 0.4)),
      area: x.sd.startsWith('서울') || (x.sd.startsWith('경기') && NAMES.includes(String(x.sg).replace('시 ', ' '))) ? 'reg' : 'cap' });
    S.place = x.sd.slice(0, 2) + ' ' + String(x.sg).replace('시 ', ' ');
    save(); t4();
  };
  const init = () => {
    load();
    $('buy').innerHTML = `<p class="note">집을 사기 전에 확인할 10가지입니다. 처음 들어 있는 숫자는 예시이니 내 숫자로 바꾸세요. 넣은 금액은 다른 기능에도 이어지고, 이 기기에만 저장됩니다.</p><div class="lessons">${TOOLS.map((t, i) => `<button type="button" class="lesson" data-go="${i + 1}"><span class="num">${i + 1}</span><span>${t[0]}<br><span class="sub">${t[1]}</span></span></button>`).join('')}</div>${note(`대출과 세금 기준은 ${RULES.asof}에 확인한 것입니다. 계약 전에는 은행과 세무사에게 다시 확인하세요.`)}`;
    document.addEventListener('click', async e => {
      const g = e.target.closest('[data-go]'), c = e.target.closest('[data-copy]');
      if (g) { S.auction = +g.dataset.go === 4 && g.closest('#dlg') ? false : S.auction; TOOLS[+g.dataset.go - 1][2](); }
      if (c) { const old = c.textContent; try { await navigator.clipboard.writeText(c.dataset.copy); c.textContent = '복사했습니다'; } catch (err) { c.textContent = '복사가 막혀 있습니다'; } setTimeout(() => { c.textContent = old; }, 1500); }
    });
  };
  return { init, fromItem, pay, balance, limit, taxOf, fee, stamp, readRegistry, readContract, estimate, feeOf, state: () => S };
})();
