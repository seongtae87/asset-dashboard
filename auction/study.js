// 경매 공부 화면. 강의와 퀴즈는 여기 적혀 있고, 실전 연습은 앱의 실제 물건(D.items)으로 만든다.
// 퀴즈 형식: [질문, [보기...], 정답 번호, 풀이]
const LESSONS = [
  { t: '경매와 공매, 뭐가 다를까', p: [
    '경매는 빚을 못 갚은 사람의 집을 법원이 파는 것이고, 공매는 주로 세금을 못 낸 사람의 집을 한국자산관리공사가 온비드에서 파는 것입니다.',
    '이 앱에 나오는 집은 모두 온비드 공매입니다. 그중 "압류재산"이 세금 때문에 나온 집입니다.',
    '가장 큰 차이는 사람을 내보내는 방법입니다. 경매는 잔금을 낸 뒤 6개월 안에 법원에 인도명령을 신청할 수 있습니다. 공매에는 이 제도가 없어서, 안 나가면 명도소송을 해야 하고 시간과 돈이 더 듭니다.'],
    q: [['공매로 산 집에서 사는 사람이 안 나갑니다. 쓸 수 없는 방법은?', ['대화로 이사 합의', '명도소송', '인도명령 신청'], 2, '인도명령은 법원 경매에만 있습니다. 공매는 합의하거나 명도소송을 해야 합니다.'],
      ['온비드의 "압류재산"은 주로 왜 나온 집일까요?', ['세금을 못 내서', '새로 지은 집이라서', '집주인이 이사해서'], 0, '밀린 세금 등을 받으려고 압류한 재산을 파는 것입니다.']] },
  { t: '입찰부터 열쇠 받기까지', p: [
    '순서는 물건 고르기 → 권리 확인 → 현장 확인 → 입찰 → 낙찰 → 잔금 → 등기 → 집 넘겨받기입니다.',
    '입찰할 때 보증금을 먼저 냅니다. 보통 최저가의 10%이고, 물건마다 다를 수 있어 공고를 봐야 합니다.',
    '낙찰받고 잔금을 못 내면 보증금을 돌려받지 못합니다. 대출이 얼마나 나오는지는 입찰 전에 은행에 물어봐야 합니다.',
    '아무도 입찰하지 않으면 유찰이고, 다음 회차에 최저가가 내려갑니다.'],
    q: [['낙찰받았는데 잔금을 못 내면?', ['보증금을 돌려받는다', '보증금을 잃는다', '최저가가 내려간다'], 1, '그래서 대출 가능 금액을 입찰 전에 확인해야 합니다.'],
      ['유찰이란?', ['아무도 사지 않아 다음 회차로 넘어감', '낙찰이 취소됨', '집이 압류됨'], 0, '유찰되면 보통 최저가가 내려갑니다. 여러 번 유찰됐다면 남들이 피한 이유부터 찾으세요.']] },
  { t: '기준이 되는 권리 찾기', p: [
    '집이 팔리면 등기부에 적힌 빚은 대부분 지워집니다. 어디부터 지워지는지 정하는 선이 말소기준권리입니다. 이 앱에서는 "기준"이라고 표시합니다.',
    '후보는 근저당권, 저당권, 압류, 가압류, 담보가등기, 경매개시결정입니다. 이 중 날짜가 가장 빠른 것이 기준입니다. 전세권도 조건이 맞으면 기준이 될 수 있습니다.',
    '기준과 그 뒤의 권리는 대부분 지워지고, 기준보다 앞선 권리는 남아서 낙찰자가 떠안을 수 있습니다.',
    '예: 2020년 근저당권, 2021년 가압류, 2022년 압류가 있으면 기준은 2020년 근저당권입니다.'],
    q: [['2019년 임차권, 2020년 가압류, 2021년 근저당권, 2022년 압류. 기준은?', ['2019년 임차권', '2020년 가압류', '2021년 근저당권'], 1, '임차권은 후보가 아닙니다. 후보 중 가장 빠른 것은 가압류입니다.'],
      ['기준보다 뒤에 생긴 근저당권은?', ['낙찰자가 갚는다', '대부분 지워진다', '세입자가 갚는다'], 1, '기준과 그 뒤에 생긴 근저당권은 매각으로 지워집니다.']] },
  { t: '세입자가 버틸 수 있을까', p: [
    '세입자가 이사 와서 전입신고를 하면 다음 날 0시부터 대항력이 생깁니다. 새 주인에게도 "보증금 받을 때까지 살겠다"고 말할 수 있는 힘입니다.',
    '다만 이 힘이 기준보다 먼저 생겨야 낙찰자에게 통합니다. 그래서 전입일과 기준 날짜를 비교합니다.',
    '같은 날이면 세입자가 늦습니다. 전입은 다음 날 0시부터 효력이 생기기 때문입니다.',
    '전입한 사람이 있는데 보증금을 모르면 가장 위험합니다. 얼마를 떠안을지 계산할 수 없습니다.'],
    q: [['전입 2021년 3월 2일, 기준 근저당권 2021년 3월 2일. 세입자는 낙찰자에게 버틸 수 있을까요?', ['버틸 수 있다', '버틸 수 없다'], 1, '전입의 효력은 3월 3일 0시에 생겨 근저당권보다 늦습니다.'],
      ['전입 2019년, 기준 2021년, 보증금 미상. 어떻게 볼까요?', ['오래됐으니 괜찮다', '얼마를 떠안을지 모르는 위험한 집이다', '세입자가 무조건 나가야 한다'], 1, '기준보다 먼저 전입했으므로 보증금 전부를 떠안을 수도 있습니다.']] },
  { t: '떠안을 돈은 얼마일까', p: [
    '팔린 돈은 순서대로 나눠 줍니다. 경매는 배당, 공매는 배분이라고 부릅니다.',
    '세입자가 확정일자를 받고 기한 안에 배분을 요구하면 순서에 따라 보증금을 받습니다. 기한 안에 요구하지 않으면 못 받을 수 있습니다.',
    '대항력 있는 세입자가 보증금을 다 받지 못하면 모자란 돈은 낙찰자가 줘야 합니다. 세금이 세입자보다 먼저 가져가서 모자라는 경우도 있습니다.',
    '이 앱의 "떠안을 돈 최대"는 세입자가 한 푼도 못 받는 가장 나쁜 경우입니다. 실제로는 더 적을 수 있습니다.'],
    q: [['대항력 있는 세입자의 보증금이 1억이고 배분으로 7,000만 원을 받았습니다. 낙찰자가 줄 돈은?', ['0원', '3,000만 원', '1억 원'], 1, '못 받은 3,000만 원을 낙찰자가 떠안습니다.'],
      ['대항력 없는 세입자가 보증금을 다 못 받으면?', ['낙찰자가 채워 준다', '낙찰자가 줄 의무는 없다'], 1, '대신 이사 문제로 협의가 길어질 수 있습니다.']] },
  { t: '팔려도 안 지워지는 권리', p: [
    '기준보다 앞선 지상권, 가처분, 가등기는 남을 수 있습니다. 특히 가등기는 나중에 본등기가 되면 집을 잃을 수 있습니다.',
    '등기부에 안 나오는 것도 있습니다. 공사비를 못 받은 사람이 집을 붙잡는 유치권, 땅과 건물 주인이 달라질 때 생기는 법정지상권이 대표적입니다. 현장과 공고문에서 찾아야 합니다.',
    '건물을 헐고 땅을 내놓으라는 가처분은 기준보다 늦어도 남을 수 있습니다.',
    '이런 말이 하나라도 보이면 초보자는 넘기는 편이 낫습니다.'],
    q: [['등기부에 나오지 않는 권리는?', ['근저당권', '유치권', '가압류'], 1, '유치권은 점유로 생깁니다. 현장에서 현수막, 잠금장치, 공고문을 확인하세요.'],
      ['기준보다 먼저 된 소유권이전 가등기가 있으면?', ['지워지니 괜찮다', '나중에 집을 잃을 수 있다', '세금만 더 낸다'], 1, '가등기 주인이 본등기를 하면 낙찰자가 소유권을 잃을 수 있습니다.']] },
  { t: '신탁, 지분, 건물만 매각', p: [
    '신탁 매각은 신탁회사가 파는 일반 매매에 가깝습니다. 압류재산 공매처럼 권리가 자동으로 지워지지 않아, 남은 권리와 세입자를 산 사람이 책임지는 조건이 많습니다. 이 앱의 "정보없음"에 많습니다.',
    '지분 매각은 집의 일부만 사는 것입니다. 마음대로 살거나 팔기 어렵고, 다른 주인이 같은 값에 먼저 살 수 있습니다.',
    '건물만 매각은 땅이 빠진 것입니다. 땅 주인에게 땅값을 내거나 건물을 철거해야 할 수도 있습니다.'],
    q: [['신탁 매각에서 특히 조심할 점은?', ['권리가 자동으로 지워진다고 믿는 것', '감정가가 공개된 것', '온비드에서 입찰하는 것'], 0, '공고문의 매수인 책임 조항과 신탁원부를 꼭 확인해야 합니다.'],
      ['아파트의 2분의 1 지분만 낙찰받았습니다. 맞는 것은?', ['집 전체를 쓸 권리가 생긴다', '다른 주인과 협의하거나 소송이 필요할 수 있다'], 1, '싸 보여도 현금으로 바꾸기까지 오래 걸릴 수 있습니다.']] },
  { t: '진짜 드는 돈 계산하기', p: [
    '진짜 가격 = 낙찰가 + 떠안을 돈 + 취득세와 등기비 + 이사 협의나 소송비 + 수리비 + 밀린 관리비입니다.',
    '밀린 관리비는 복도, 승강기 같은 공용 부분을 새 주인이 떠안을 수 있습니다. 관리사무소에 물어보세요.',
    '취득세는 집값과 가진 집 수에 따라 크게 달라집니다. 입찰 전에 세무사나 구청에 확인하세요.',
    '비교할 값은 감정가가 아니라 요즘 실제 거래가입니다. 감정가는 몇 달 전 값일 수 있습니다.'],
    q: [['낙찰가 1억, 떠안을 보증금 8,000만, 세금과 수리비 1,000만. 진짜 드는 돈은?', ['1억 원', '1억 1,000만 원', '1억 9,000만 원'], 2, '세 가지를 모두 더해야 합니다.'],
      ['싼지 비싼지 무엇과 비교할까요?', ['감정가만', '최근 실제 거래가', '첫 회차 최저가'], 1, '국토교통부 실거래가에서 같은 단지, 비슷한 면적을 확인하세요.']] },
  { t: '입찰 전 마지막 확인', p: [
    '1. 등기부등본을 입찰 직전에 새로 뗍니다.',
    '2. 공매재산명세서에서 세입자, 보증금, 배분요구 여부를 봅니다.',
    '3. 전입세대를 확인합니다. 등록된 사람이 없다고 나와도 현장을 봅니다.',
    '4. 현장에서 사는 사람, 누수, 유치권 표시, 밀린 관리비를 확인합니다.',
    '5. 실거래가로 최고 입찰가를 정하고 그 위로는 쓰지 않습니다.',
    '6. 첫 입찰이라면 법무사 등 전문가에게 권리분석을 맡깁니다.'],
    q: [['등기부등본은 언제 떼어 볼까요?', ['처음 볼 때 한 번만', '입찰 직전에 다시', '낙찰받은 뒤'], 1, '그 사이 새 권리가 생겼을 수 있습니다.'],
      ['입찰 경쟁이 심할 것 같으면?', ['미리 정한 최고가를 지킨다', '이길 때까지 올린다'], 0, '못 사는 것보다 비싸게 사는 것이 더 큰 손해입니다.']] },
];
const TERMS = [
  ['감정가', '전문가가 매긴 집값. 요즘 시세와 다를 수 있음'], ['최저가', '이번 회차에 써낼 수 있는 가장 낮은 값'], ['유찰', '아무도 사지 않아 다음 회차로 넘어감'],
  ['말소기준권리', '이 권리와 그 뒤의 권리가 대부분 지워지는 기준선'], ['근저당권', '은행 등이 돈을 빌려주고 집에 걸어 둔 담보'],
  ['가압류', '재판 전에 재산을 못 팔게 묶어 둔 것'], ['압류', '빚이나 세금을 받으려고 재산을 묶은 것'],
  ['대항력', '세입자가 새 주인에게도 버틸 수 있는 힘'], ['확정일자', '계약서에 받는 날짜 도장. 배분 순서를 정함'],
  ['배분요구', '팔린 돈에서 내 몫을 달라고 신청하는 것. 경매는 배당요구'], ['임차권등기', '이사 나간 뒤에도 세입자 권리를 지키는 등기'],
  ['명도', '살던 사람을 내보내고 집을 넘겨받는 것'], ['유치권', '공사비 등을 받을 때까지 집을 붙잡아 두는 권리'],
  ['법정지상권', '땅 주인이 달라져도 건물을 계속 둘 수 있는 권리'], ['위임기관', '세금 등을 걷으려고 공매를 맡긴 곳'],
];

const STUDY = 'auctionStudy.v1';
const BASE_KINDS = ['근저당권', '저당권', '압류', '가압류', '강제경매', '임의경매'];
let st = { done: [], n: 0, ok: 0 }, drill = null;
const saveStudy = () => { try { localStorage.setItem(STUDY, JSON.stringify(st)); } catch (e) {} };

// 규칙이 분명한 집만 문제로 낸다. 가등기, 전세권, 지분처럼 예외가 있는 집은 뺀다.
function drillItems() {
  return D.items.filter(x => {
    if (!x.regs || !x.ten?.length || x.ten.some(t => !t[0])) return false;
    const regs = x.regs.filter(r => r[1] !== '위임기관');
    if (regs.some(r => ![...BASE_KINDS, '임차권'].includes(r[1]))) return false;
    const c = regs.filter(r => BASE_KINDS.includes(r[1])).sort((a, b) => a[0] < b[0] ? -1 : 1);
    return c.length >= 2 && c[0][0] < c[1][0] && c[0][3];
  });
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function makeDrill(x) {
  const regs = x.regs.filter(r => r[1] !== '위임기관'), name = r => `${r[0]} ${r[1]}`;
  const base = regs.filter(r => BASE_KINDS.includes(r[1])).sort((a, b) => a[0] < b[0] ? -1 : 1)[0];
  const others = shuffle([...new Set(regs.map(name))].filter(n => n !== name(base))).slice(0, 3);
  const opts = [name(base), ...others].sort(), old = x.ten.filter(t => t[0] < base[0]);
  const qs = [['기준이 되는 권리는 무엇일까요?', opts, opts.indexOf(name(base)), `가장 빠른 후보 권리는 ${name(base)}입니다.`],
    ['낙찰자에게 버틸 수 있는 세입자가 있을까요?', ['있다', '없다'], old.length ? 0 : 1, old.length
      ? `전입 ${old[0][0]}이 기준 ${base[0]}보다 빠릅니다.` : `가장 빠른 전입 ${x.ten.map(t => t[0]).sort()[0]}이 기준 ${base[0]}보다 빠르지 않습니다.`]];
  if (old.length === 1 && old[0][1] && x.p) {
    const sum = x.p + old[0][1], o = [won(x.p), won(sum), won(old[0][1])];
    if (new Set(o).size === 3) qs.push([`최저가는 ${won(x.p)}입니다. 세입자가 한 푼도 못 받는 가장 나쁜 경우, 드는 돈은?`, o, 1, `최저가 ${won(x.p)}에 보증금 ${won(old[0][1])}을 더합니다. 세금과 수리비는 따로입니다.`]);
  }
  const line = [...regs.map(r => [r[0], r[1], r[2]]), ...x.ten.map(t => [t[0], '세입자 전입', t[1]])].sort((a, b) => a[0] < b[0] ? -1 : 1);
  return { x, qs, line };
}

const quizHtml = (qs, key) => qs.map((q, i) => `<div class="quiz" data-key="${key}" data-i="${i}"><p>${i + 1}. ${esc(q[0])}</p>${
  q[1].map((o, j) => `<button type="button" class="opt" data-j="${j}">${esc(o)}</button>`).join('')}<div class="why" role="status"></div></div>`).join('');

// 답을 고르면 바로 풀이를 보여 준다. 모두 맞히면 onAll(첫 시도에 다 맞았는지)을 부른다.
function wireQuiz(root, qs, onAll) {
  const first = [], solved = new Set();
  root.querySelectorAll('.quiz').forEach(box => box.onclick = e => {
    const b = e.target.closest('.opt'), i = +box.dataset.i;
    if (!b || solved.has(i)) return;
    const right = +b.dataset.j === qs[i][2];
    if (first[i] === undefined) first[i] = right;
    b.classList.add(right ? 'right' : 'wrong');
    box.querySelector('.why').textContent = right ? '맞았습니다. ' + qs[i][3] : '아닙니다. 다시 골라 보세요.';
    if (!right) { b.disabled = true; return; }
    solved.add(i);
    box.querySelectorAll('.opt').forEach(o => o.disabled = true);
    if (solved.size === qs.length) onAll(first.every(Boolean));
  });
}

function openSheet(label, html) {
  $('dlg').innerHTML = `<div class="dh"><span class="badge">${esc(label)}</span><span class="sp"></span><button type="button" id="cls">닫기</button></div><div class="db">${html}</div>`;
  $('cls').onclick = () => $('dlg').close();
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}

function openLesson(i) {
  const l = LESSONS[i];
  openSheet(`${i + 1}강`, `<h2>${esc(l.t)}</h2>${l.p.map(s => `<p class="para">${esc(s)}</p>`).join('')}<h3>확인 문제</h3>${quizHtml(l.q, 'l')}
    <button type="button" class="more" id="next" hidden>${i + 1 < LESSONS.length ? '다음 강의' : '실전 연습 하기'}</button>`);
  wireQuiz($('dlg'), l.q, () => {
    if (!st.done.includes(i)) st.done.push(i);
    saveStudy(); renderStudy(); $('next').hidden = false; $('next').scrollIntoView({ block: 'nearest' });
  });
  $('next').onclick = () => i + 1 < LESSONS.length ? openLesson(i + 1) : openDrill();
}

function openDrill() {
  const pool = drillItems().filter(x => x.id !== drill?.x.id);
  if (!pool.length) return;
  // 버틸 세입자가 있는 집이 훨씬 많아서, 찍어서 못 맞히게 있는 집과 없는 집을 반반으로 낸다
  const want = Math.random() < 0.5, half = pool.filter(x => x.ten.some(t => t[2]) === want), from = half.length ? half : pool;
  drill = makeDrill(from[Math.floor(Math.random() * from.length)]);
  const { x, qs, line } = drill;
  openSheet('실전 연습', `<h2>${esc(x.sd)} ${esc(x.sg)} ${esc(x.kind)}</h2><div class="sub">지금 공매에 나온 실제 집입니다.</div>
    <table class="tl" style="margin-top:12px"><tr><th>날짜</th><th>내용</th><th class="n">금액</th></tr>${line.map(r =>
      `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="n">${r[2] ? won(r[2]) : r[1] === '세입자 전입' ? '모름' : ''}</td></tr>`).join('')}</table>
    <h3>문제</h3>${quizHtml(qs, 'd')}
    <div id="after" hidden><button type="button" class="more" id="again">다음 집 풀기</button><button type="button" class="more" id="see">이 집 자세히 보기</button></div>
    <p class="note" style="margin-top:14px">연습용입니다. 공개된 자료만으로 만든 문제라 실제 권리관계는 더 복잡할 수 있습니다.</p>`);
  wireQuiz($('dlg'), qs, clean => {
    st.n++; if (clean) st.ok++;
    saveStudy(); renderStudy(); $('after').hidden = false; $('after').scrollIntoView({ block: 'nearest' });
  });
  $('again').onclick = openDrill;
  $('see').onclick = () => open(x.id);
}

function renderStudy() {
  const n = drillItems().length;
  $('study').innerHTML = `<div class="box"><b>기초 강의 ${st.done.length}/${LESSONS.length}</b><div class="bar"><i style="width:${st.done.length / LESSONS.length * 100}%"></i></div>
      <div class="sub">${st.n ? `실전 연습 ${st.n}집 중 ${st.ok}집을 한 번에 맞혔습니다.` : '1강부터 차례로 보세요. 확인 문제를 맞히면 완료됩니다.'}</div></div>
    <button type="button" class="drill" id="drill" ${n ? '' : 'disabled'}><b>실전 연습</b><span>${n ? `지금 나온 실제 집 ${n}곳으로 권리분석을 풀어 봅니다.` : '지금은 문제로 낼 집이 없습니다.'}</span></button>
    <h2 class="sh">기초 강의</h2><div class="lessons">${LESSONS.map((l, i) => `<button type="button" class="lesson" data-l="${i}"><span class="num ${st.done.includes(i) ? 'ok' : ''}">${st.done.includes(i) ? '✓' : i + 1}</span>${esc(l.t)}</button>`).join('')}</div>
    <h2 class="sh">용어 사전</h2><dl class="terms">${TERMS.map(t => `<div><dt>${esc(t[0])}</dt><dd>${esc(t[1])}</dd></div>`).join('')}</dl>
    <p class="note" style="margin-top:14px">기초 공부용 설명입니다. 법과 세금은 바뀔 수 있고 예외도 많으니, 실제 입찰 전에는 전문가에게 확인하세요.</p>`;
}

function showView(v) {
  for (const k of ['homes', 'study', 'buy']) $(k).hidden = k !== v;
  document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  history.replaceState(null, '', v === 'homes' ? location.pathname : '#' + v);
  scrollTo(0, 0);
}

function initStudy() {
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(STUDY) || '{}')); } catch (e) {}
  renderStudy();
  $('views').onclick = e => { const b = e.target.closest('button'); if (b) showView(b.dataset.v); };
  $('study').onclick = e => { const b = e.target.closest('.lesson'); if (b) openLesson(+b.dataset.l); else if (e.target.closest('#drill')) openDrill(); };
  showView(['#study', '#buy'].includes(location.hash) ? location.hash.slice(1) : 'homes');
}
