/* KREP 실스크립트 기반 AI 상담 시뮬레이터
   원문: attachments/2026-12-14/KREP고객센터 중복거래 스크립트_(2026.12).xlsx
        · (상세)중복거래스크립트_20260917  · 중복거래스크립트_2026 · 단축응대스크립트
   모든 상담사 발화는 위 시트 문장을 옮기고 가맹점·카드사·승인번호만 가상 값으로 치환했다. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ config */
  var STORE = '광명 하안동 백반집';
  var BIZNO = '214-88-31702';
  var AGENT = '김서연';
  var CENTER_TEL = '1566-6700';
  var TX = { date: '2026-12-13', label: '어제(12월 13일)', time: '12시 41분', amount: '48,000원', count: 2 };
  var APPR = { pending: '4821 3148', auto: '4821 5573', cardNo: '5310-****-****-2748' };
  var CARD_LABEL = { shinhan: '신한카드', samsung: '삼성카드', lotte: '롯데카드', hana: '하나카드', kb: '국민카드', nh: '농협카드' };
  var EL = {};

  var state = {
    scn: 's1', card: 'shinhan', pay: 'credit', mtype: 'new',
    node: null, name: null, nameRefused: false, branch: null,
    turns: [], flags: {}, done: false, auto: false, voice: false,
    runId: 0, timer: null, startTs: 0, lastQ: '', stop: false, cbTime: '오후 3시'
  };
  var FLOWS = {};

  /* ------------------------------------------------------------------ utils */
  function $(id) { return document.getElementById(id); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function cardLabel() { return CARD_LABEL[state.card] || '신한카드'; }
  function isShinhan() { return state.card === 'shinhan'; }
  function payLabel() { return state.pay === 'check' ? '체크' : '신용'; }
  function nm() { return state.name || '성함미확인'; }
  function reduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  function toast(msg) {
    if (!EL.toast) return;
    EL.toast.textContent = msg;
    EL.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { EL.toast.classList.remove('show'); }, 2400);
  }

  /* ------------------------------------------------------------------ TTS */
  var TTS = {
    supported: typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined',
    voice: null,
    ready: false,
    init: function () {
      if (!TTS.supported) return;
      var pick = function () {
        var vs = window.speechSynthesis.getVoices() || [];
        var ko = vs.filter(function (v) { return /^ko/i.test(v.lang); });
        TTS.voice = ko[0] || null;
        TTS.ready = true;
      };
      pick();
      try { window.speechSynthesis.addEventListener('voiceschanged', pick); } catch (e) {}
    },
    speak: function (text, opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        if (!TTS.supported || state.stop) { resolve(); return; }
        var clean = String(text).replace(/›/g, ' ').replace(/[“”]/g, '').replace(/\s+/g, ' ').trim();
        if (!clean) { resolve(); return; }
        try { window.speechSynthesis.cancel(); } catch (e) {}
        var u = new window.SpeechSynthesisUtterance(clean);
        u.lang = 'ko-KR';
        u.rate = opts.rate || 1.02;
        u.pitch = opts.pitch || 1;
        if (TTS.voice) u.voice = TTS.voice;
        var done = false;
        var fin = function () { if (!done) { done = true; resolve(); } };
        u.onend = fin; u.onerror = fin;
        var started = false;
        u.onstart = function () { started = true; };
        try { window.speechSynthesis.speak(u); } catch (e) { fin(); return; }
        /* 음성이 아예 없는 환경(헤드리스·정책 차단)에서 통화가 멈추지 않도록 */
        setTimeout(function () {
          if (started || done) return;
          var vs = (TTS.supported && window.speechSynthesis.getVoices()) || [];
          if (vs.length === 0) {
            fin();
            if (!TTS.warned) { TTS.warned = true; toast('이 브라우저에서 음성을 찾지 못해 텍스트로 진행합니다.'); }
          }
        }, 1600);
        setTimeout(fin, Math.min(30000, 1400 + clean.length * 110));
      });
    },
    cancel: function () { if (TTS.supported) { try { window.speechSynthesis.cancel(); } catch (e) {} } }
  };

  /* ------------------------------------------------------------------ texts */
  function greetText() {
    if (state.mtype === 'new') {
      return '안녕하십니까? ' + STORE + '을 방문하신 손님의 결제건 중 어제(12월 13일)자에 중복거래건이 있어 연락드린 중복거래 확인센터 ' + AGENT + '입니다. ' + STORE + ' 맞습니까?';
    }
    return '안녕하십니까? 중복거래 확인센터 ' + AGENT + '입니다. ' + STORE + ' 맞습니까?';
  }
  function purposeText() { return '어제(12월 13일) 중복거래건이 있어 연락드렸습니다. 잠시 통화 가능하십니까?'; }
  function detailText() {
    return '어제 ' + TX.time + '에 동일한 ' + cardLabel() + '로 ' + TX.amount + '이 2번 발생되었습니다. 2건 모두 정상거래 맞습니까?';
  }
  function voidText() {
    var t = '마지막 거래 1건(승인번호 ' + APPR.auto + ')은 입금요청 해 드리고, 나머지 1건(승인번호 ' + APPR.pending + ')에 대해서는 무효거래로 매입이 되지 않도록 카드사에 전달해 드리도록 하겠습니다.';
    if (isShinhan()) {
      return t + ' 무효거래건은 영업일 기준 2-3일 내로 취소여부 확인 가능합니다.';
    }
    t += state.pay === 'check'
      ? ' 해당 거래가 체크카드로 결제가 되었기 때문에 카드주(손님)께는 입금까지 다소 기간이 소요될 수 있으니, 정확한 입금일정 문의는 해당 카드사로 확인 부탁드립니다.'
      : ' 카드주(손님)께는 1건만 청구될 예정입니다.';
    t += ' 다만 무효거래 전달이 승인취소 처리되는 것은 아니므로, 승인취소까지 필요하신 경우 가맹점에서 ' + cardLabel() + ' 고객센터로 별도 승인취소 요청 부탁드립니다. 승인취소 요청이 필요하시면 승인번호와 카드사 고객센터 연락처 안내드리겠습니다.';
    t += ' 해당 내용은 승인번호 취소까지 필요하신 경우 참고사항으로 안내드린 내용이며, 말씀해 주신대로 해당 거래건은 카드주에게는 1건만 청구될 예정입니다.';
    return t;
  }
  function paySentence() {
    return state.pay === 'check'
      ? '해당 거래가 체크카드로 결제가 되었기 때문에 카드주(손님)께는 입금까지 시간이 소요될 수 있습니다.'
      : '카드주(손님)께는 청구서상 1건만 청구될 수 있도록 전달드리고 있는 점 참고 부탁드립니다.';
  }

  /* ------------------------------------------------------------------ node builders */
  function A(text, cell, title, raw, next, extra) {
    var n = { who: 'agent', text: text, src: { cell: cell, title: title, raw: raw }, next: next };
    if (extra) { for (var k in extra) n[k] = extra[k]; }
    return n;
  }
  function M(q, options) { return { who: 'merchant', q: q, options: options }; }
  function O(label, next, k, extra) {
    var o = { label: label, next: next, k: k || [] };
    if (extra) { for (var x in extra) o[x] = extra[x]; }
    return o;
  }

  /* ------------------------------------------------------------------ common nodes */
  function commonNodes() {
    return {
      a_greet: A(greetText,
        state.mtype === 'new' ? 'B12' : 'B9',
        state.mtype === 'new' ? '첫인사 · 가맹점 정보 [신규]' : '첫인사 · 가맹점 정보 [기존]',
        state.mtype === 'new'
          ? '안녕하십니까? 000(가맹점명)을 방문하신 손님의 결제건 중 00일(어제)자에 중복거래건이 있어 연락드린 중복거래 확인센터 000(상담사명)입니다. 000(가맹점명) 맞습니까?'
          : '안녕하십니까? 중복거래 확인센터 000 (상담사명)입니다. 000 (가맹점명) 맞습니까?\n\n※ 신규 가맹점은 보이스피싱 의심 가능성이 있어 안내 속도를 천천히, 명확하게.',
        'm_ok'),
      m_ok: M('가맹점 확인 — 맞으십니까?', [
        O('네, 맞습니다.', 'a_purpose', ['네', '맞', '예', '그래', '그렇'], { mark: 'basic' }),
        O('전화 잘못 거신 것 같습니다.', 'a_wrong', ['잘못', '아니', '다른 집', '그런 집', '모르는'])
      ]),
      a_wrong: A('죄송합니다. 사업자번호 ' + BIZNO + '로 등록된 가맹점으로 연락드렸습니다. 혹시 ' + STORE + ' 아니신가요?',
        'B4', '필수 체크사항 · 기본사항',
        '1. 기본사항 : 가맹점명, 사업자번호, 주소지, 대표자명', 'm_ok2'),
      m_ok2: M('가맹점 일치 재확인', [
        O('아, 네, 맞습니다.', 'a_purpose', ['네', '맞', '예'], { mark: 'basic' }),
        O('아니요, 다른 집입니다.', 'a_notarget', ['아니', '다른', '아닙니다'])
      ]),
      a_notarget: A('죄송합니다. 번호를 다시 확인하겠습니다. 좋은 하루 되세요.',
        'B4', '기본사항 확인', '가맹점 정보(사업자번호) 불일치 시 통화 종료', null, { finish: 'r_notarget' }),
      a_purpose: A(purposeText, 'B10', '통화목적 · 가능여부',
        '00일 (또는 어제) 중복거래건이 있어 연락드렸습니다. 잠시통화 가능하십니까? (고객답변 必)', 'm_available'),
      m_available: M('통화 가능하십니까?', [
        O('네, 잠깐 통화 가능합니다.', 'a_detail', ['네', '가능', '얘기', '말씀'], { mark: 'basic' }),
        O('지금 바빠서요. 나중에 전화주세요.', 'a_callback', ['바빠', '바쁘', '나중', '통화 어려', '지금 안'])
      ]),
      a_detail: A(detailText, 'B23', '통화 수긍 시 · 거래내역 안내',
        '00일 (또는 어제) 0시 0분에 동일한 00카드로 000원이 0번 발생되었습니다. 0건 모두 정상거래 맞습니까?',
        'm_detail', { mark: 'tx' }),
      a_callback: A('통화가능 시간을 말씀해 주시면 제가 다시 연락드리도록 하겠습니다. 몇 시쯤 통화 가능하실까요?',
        'B14', '통화 거부 · (1) 재통화 요청',
        '통화가능 시간을 말씀해 주시면 제가 다시 연락드리도록 하겠습니다. 몇 시쯤 통화 가능하실까요?', 'm_time'),
      m_time: M('재통화 시간', [
        O('오후 3시쯤이요.', 'a_cb_end', ['3시', '세시', '오후', '시간', '내일'], { cb: '오후 3시' }),
        O('제가 센터로 직접 전화할게요.', 'a_tel1', ['직접', '전화할게', '번호', '센터로'])
      ]),
      a_cb_end: A('네, 말씀하신 시간에 다시 연락드리겠습니다. 감사합니다. 저는 상담사 ' + AGENT + '이었습니다.',
        'B14', '재통화 약속', '통화가능 시간을 말씀해 주시면 제가 다시 연락드리도록 하겠습니다.', null, { finish: 'r_callback' }),
      a_tel1: A('고객센터 대표번호라 바로 통화가 지연될 수 있으니, 고객님 확인 가능한 시간에 제가 다시 전화드리겠습니다. 몇 시쯤 통화 가능하실까요?',
        'B14', '통화 거부 · (2) 직접 연락 언급 ①',
        '고객센터 대표번호라 바로 통화가 지연될 수 있으니 고객님 확인 가능한 시간에 제가 다시 전화드리겠습니다. 몇 시쯤 통화 가능하실까요?', 'm_tel'),
      m_tel: M('재통화 시간 재확인', [
        O('그래도 제가 직접 전화할게요.', 'a_tel2', ['직접', '내가', '제가 전화']),
        O('오후 3시요.', 'a_cb_end', ['3시', '오후', '시간'], { cb: '오후 3시' })
      ]),
      a_tel2: A('고객센터 대표번호는 ' + CENTER_TEL + '입니다. 확인 후 연락 부탁드립니다. 연락 없으시면 제가 다시 한번 연락드리도록 하겠습니다.',
        'B14', '통화 거부 · (2) 직접 연락 언급 ②',
        '고객센터 대표번호는 1566-6700입니다. 확인 후 연락 부탁드립니다. 연락 없으시면 제가 다시 한번 연락드리도록 하겠습니다.', 'm_tel2'),
      m_tel2: M('센터 연락 의향', [
        O('보이스피싱인 것 같아서 제가 확인하고 연락할게요.', 'a_tel3', ['보이스피싱', '사기', '확인하고', '제가 연락']),
        O('알겠습니다. 그럼 그렇게 하세요.', 'a_tel_end', ['알겠', '그래', '네'])
      ]),
      a_tel3: A('네, 고객센터 대표번호는 ' + CENTER_TEL + '입니다. 연락 부탁드리겠습니다.',
        'B14', '통화 거부 · (2) ③ 보이스피싱 의심 → 재연락 약속 X',
        '③ \'보이스피싱 의심\'으로 당 센터로 연락하겠다 의도시 > 저희가 다시 연락드리겠다 언급 X\n- 네, 고객센터 대표번호는 1566-6700입니다. 연락 부탁드리겠습니다.',
        null, { finish: 'r_direct' }),
      a_tel_end: A('네, 확인 후 연락 주시면 감사하겠습니다. 저는 상담사 ' + AGENT + '이었습니다. 좋은 하루 되세요.',
        'B14', '통화 거부 · 직접 연락 종료', '고객센터 대표번호 안내 후 종료', null, { finish: 'r_direct' }),
      a_refuse1: A('고객님, 중복거래의 경우 발생되는 건별로 정상거래 여부 확인 후 대금 지급을 위해 ' + cardLabel() + '로 전달하려면 확인 절차의 과정이 필요하여 부득이하게 연락을 드린 점 양해 부탁드립니다. 혹시 불편하시지 않은 시간대 말씀해 주시면 그 시간대에 연락 드리는 것도 불편하실까요?',
        'B55', '민원성 · 정상거래요청가맹점 [1차 양해]',
        '고객님 중복거래의 경우 발생되는 건별로 정상거래 여부 확인 후 대금 지급을 위해 00카드사로 전달하려면 확인 절차의 과정이 필요하여 부득이하게 연락을 드린 점 양해 부탁드립니다. 혹시 불편하시지 않은 시간대 말씀해 주시면 그 시간대에 연락 드리는 것도 불편하실까요?',
        'm_refuse2'),
      m_refuse2: M('수신거부 의사', [
        O('그래도 이런 전화는 받기 싫습니다.', 'a_refuse2', ['싫', '하지 마', '하지마', '그만', '수신거부', '연락하지']),
        O('네, 그럼 통화하겠습니다.', 'a_purpose', ['네', '통화', '알겠']),
        O('그럼 오후 3시 이후로 연락 주세요.', 'a_cb_end', ['3시', '오후', '시간'], { cb: '오후 3시 이후' })
      ]),
      a_refuse2: A('고객님, 혹시라도 모르는 용지미출력 재결제나 통신장애 등의 오결제건에 대해서도 연락드리지 않는데 괜찮으실까요? 관련 문제 발생 시에는 가맹점에서 자체 처리 부탁드리고, 전화 더 이상 나가지 않게 ' + cardLabel() + '에 전달하도록 하겠습니다. 불편드려 죄송합니다. 저는 ' + AGENT + '이었습니다. 감사합니다.',
        'B55', '민원성 · 미수긍 → 정상거래요청가맹점 등록',
        '고객님 혹시라도 모르는 용지미출력 재결제나 통신장애 등의 오결제건에 대해서도 연락드리지 않는데 괜찮으실까요? 관련 문제 발생시에는 가맹점에서 자체 처리 부탁드리고 전화 더 이상 나가지 않게 00카드사에 전달하도록 하겠습니다. 불편드려 죄송합니다. 저는 000이었습니다. 감사합니다.',
        null, { finish: 'r_refuse' })
    };
  }

  function nameNodes(finishKey) {
    return {
      a_name: A('마지막으로 전화 받으시는 분 성함 확인 부탁드립니다.',
        'B17', '성함확인 · 끝인사',
        '마지막으로 전화 받으시는 분 성함 확인 부탁드립니다.\n※ 성함 확인 거부시 끝인사 종료 (확인되는 성별, 직급 등 만 기재, \'직원분으로 또는 남성으로 남겨드리겠습니다\' 해당 멘트 생략)',
        'm_name', { mark: 'name', askName: true }),
      m_name: M('통화자 성함', [
        O('이영수입니다.', 'a_end', ['이영수', '입니다', '이에요', '예요'], { setName: '이영수' }),
        O('성함은 말씀드리기 어렵습니다.', 'a_end', ['어렵', '싫', '안', '거부', '왜'], { refuseName: true })
      ]),
      a_end: A(function () {
        return state.nameRefused
          ? '(불편하시면 말씀 안 해주셔도 됩니다.) 확인 감사합니다. 저는 상담사 ' + AGENT + '이었습니다. 좋은 하루 되세요.'
          : '확인 감사합니다. 저는 상담사 ' + AGENT + '이었습니다. 좋은 하루 되세요.';
      }, 'B17', '성함 답변 / 거부 분기',
        '1. [고객 : 성함 답변] 확인 감사합니다. 저는 상담사 000 였습니다. 좋은 하루 되세요.\n2. [고객 : 성함 거부] (불편하시면 말씀 안해주셔도 됩니다.) 확인 감사합니다. 저는 상담사 000 였습니다. 좋은 하루 되세요.',
        null, { finish: finishKey })
    };
  }

  /* ------------------------------------------------------------------ flows */
  function buildFlow(scn) {
    var base = commonNodes();
    var nmNodes, flow;

    if (scn === 's1') {
      nmNodes = nameNodes('r_release');
      flow = {
        m_detail: M('2건 모두 정상거래입니까?', [
          O('네, 2건 다 정상이에요.', 'a_release', ['정상', '맞', '둘', '네', '두 건']),
          O('아니요, 1건만 결제했어요.', 'a_ask_one', ['1건', '한건', '한 건', '하나', '아니'], { crossHint: '② 무효처리 시나리오로 이어집니다', cross: { scn: 's2', node: 'a_ask_one' } })
        ]),
        a_release: A('확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.',
          'B16', '정상 답변 → [전산] 보류해제',
          '[고객 답변 必 : "네" > 보류해제] 확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.\n[전산] 보류해제 : 고객명/고객정상결제', 'a_name'),
        a_name: nmNodes.a_name, m_name: nmNodes.m_name, a_end: nmNodes.a_end
      };
    }

    if (scn === 's2') {
      nmNodes = nameNodes('r_void');
      flow = {
        m_detail: M('2건 모두 정상거래입니까?', [
          O('아니요, 1건만 결제했어요.', 'a_ask_one', ['1건', '한건', '한 건', '아니']),
          O('네, 2건 다 정상이에요.', 'a_release', ['정상', '맞', '둘', '네'], { crossHint: '① 보류해제로 이어집니다', cross: { scn: 's1', node: 'a_release' } })
        ]),
        a_release: A('확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.',
          'B16', '정상 답변 → [전산] 보류해제',
          '[고객 답변 必 : "네" > 보류해제] 확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.', 'a_name'),
        a_ask_one: A('2건 중 1건만 정상거래가 맞습니까?',
          'B25', '무효 확인 · 일반 무효',
          '[일반 무효] 2건 중 1건만 정상거래가 맞습니까? (또는 처리 보류건 수에 맞게 진행) 0건 중 0건만 정상거래가 맞습니까?\n[고객 답변 必 "네, 0건 만 맞습니다."]', 'm_confirm_one'),
        m_confirm_one: M('1건만 정상거래가 맞습니까?', [
          O('네, 1건만 맞습니다.', 'a_approval_no', ['네', '맞']),
          O('그건 잘 모르겠어요.', 'a_unknown', ['모르', '글쎄', '확인 안'])
        ]),
        a_unknown: A('바로 확인이 어려우시면 제가 안내 드리겠습니다. 확인되는 정상 거래건 기준으로 진행하겠습니다.',
          'B25', '무효 확인 · ④ 확인 불가 시',
          '[확인불가시] ④ 바로 확인이 어려우시면, 제가 안내 드리겠습니다.', 'a_approval_no'),
        a_approval_no: A('정상 결제로 확인되는 승인번호 확인 가능하십니까?',
          'B25', '무효 확인 · 승인번호 확인',
          '정상 결제로 확인 되는 승인번호 확인 가능하십니까? > 정상 확인 되는 승인번호에 따라 상담사 무효 응대 상이', 'm_approval'),
        m_approval: M('정상 결제 승인번호', [
          O('모르겠습니다.', 'a_reason', ['모르', '글쎄', '없']),
          O(APPR.auto + ' 입니다. (입금되는 건)', 'a_reason', ['4821', '승인번호', APPR.auto], { mark: 'approval' })
        ]),
        a_reason: A('결제가 잘못된 사유가 어떻게 되십니까?',
          'B25', '무효 확인 · 오결제 사유',
          '결제가 잘못된 사유가 어떻게 되십니까?\n※ 오결제 사유 미답변시 이후 응대 진행 (필수 확인 X)', 'm_reason'),
        m_reason: M('오결제 사유', [
          O('손님이 한 번만 결제했다고 하네요.', 'a_void', ['손님', '한 번', '1번', '한번']),
          O('잘 모르겠습니다.', 'a_void', ['모르', '글쎄'])
        ]),
        a_void: A(voidText, isShinhan() ? 'B27' : 'B28',
          isShinhan() ? '무효 안내 [신한]' : '무효 안내 [롯데·하나·삼성·국민·농협]',
          isShinhan()
            ? '마지막 거래 1건 (승인번호 8자리)은 입금요청 해 드리고 나머지 1 건 (승인번호 8자리)에 대해서는 무효거래로 매입이 되지 않도록 카드사에 전달해 드리도록 하겠습니다.\n무효거래건 영업일 기준 2-3일내로 취소여부 확인 가능합니다.\n※ 신한 : 무효처리 시 \'취소\' 처리'
            : '마지막 거래 1건 (승인번호 00000000)은 입금요청 해 드리고 나머지 1 건(승인번호 00000000)에 대해서는 무효거래로 매입이 되지 않도록 카드사에 전달해 드리도록 하겠습니다.\n▶ 신용 / 체크 구분안내\n① 신용 - 카드주(손님)께는 1건만 청구될 예정입니다.\n② 체크 - 해당 거래가 체크카드로 결제가 되었기 때문에 카드주(손님)께는 입금까지 다소 기간이 소요될 수 있으니 정확한 입금일정 문의는 해당 카드사로 확인부탁드립니다.\n다만 무효거래 전달이 승인취소 처리되는 것은 아니므로, 승인취소까지 필요하신 경우 가맹점에서 00카드 고객센터로 별도 승인취소 요청 부탁드립니다.\n※ 롯데,하나,삼성,국민,농협 : 무효시 \'미매입\' 처리',
          'm_cancel_need', { mark: 'approval', flag: 'voidAnnounced' }),
        m_cancel_need: M('승인번호 취소까지 필요하십니까?', [
          O('아니요, 청구만 안 되면 됩니다.', 'a_name', ['아니', '청구만', '됐', '괜찮']),
          O('그럼 승인번호 취소도 해주셔야죠.', 'a_authority', ['취소', '해주', '권한'])
        ]),
        a_authority: A('고객님 죄송합니다만, 저희 센터에서는 승인번호 취소 권한이 없기 때문에, 승인번호 취소까지 꼭 필요하시다면 가맹점에서 해당 ' + cardLabel() + '사로 직접 취소 요청하시면 됩니다. 취소하실 승인번호는 ' + APPR.pending + '(보류건), ' + cardLabel() + ' 고객센터 번호는 [카드사 고객센터 번호] 입니다. 메모 가능하십니까?',
          'B30', '당센터 승인번호 취소 요구 시',
          '고객님 죄송합니다만, 저희 센터에서는 승인번호 취소 권한의 없기 때문에 승인번호 취소까지 꼭 필요하시다면 가맹점에서 해당 00카드사로 직접 취소 요청하시면 됩니다.\n취소하실 승인번호와 00카드사 고객센터 번호 안내해 드리겠습니다. 메모 가능하십니까?',
          'm_memo', { flag: 'cancelGuide' }),
        m_memo: M('메모 가능하십니까?', [
          O('네, 메모했습니다.', 'a_name', ['네', '메모', '적었'], { mark: 'approval' })
        ]),
        a_name: nmNodes.a_name, m_name: nmNodes.m_name, a_end: nmNodes.a_end
      };
    }

    if (scn === 's3') {
      nmNodes = nameNodes(function () {
        return state.branch === 'pending' ? 'r_void_cancel' : state.branch === 'auto' ? 'r_auto_cancel' : 'r_pending';
      });
      flow = {
        m_detail: M('가맹점이 “1건 취소했어요”라고 말합니다', [
          O('1건은 제가 어제 취소했어요.', 'a_ask_cancel', ['취소', '했어', '1건']),
          O('네, 2건 다 정상이에요.', 'a_release', ['정상', '맞', '둘', '네'], { crossHint: '① 보류해제로 이어집니다', cross: { scn: 's1', node: 'a_release' } })
        ]),
        a_release: A('확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.',
          'B16', '정상 답변 → [전산] 보류해제',
          '[고객 답변 必 : "네" > 보류해제] 확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.', 'a_name'),
        a_ask_cancel: A('고객님, 그럼 1건만 입금 받아보시면 되십니까? 1건 취소하셨다고 말씀해주셨는데, 언제, 어떤 방법으로 취소를 하셨을까요? 취소하신 승인번호 확인 가능하실까요?',
          'B42', '전산상 취소 확인되지 않을 때 · 필수 확인',
          '고객님 그럼 1건만 입금 받아보시면 되십니까? 1건 취소하셨다고 말씀해주셨는데 언제, 어떤 방법으로 취소를 하셨을까요? ★취소하신 승인번호 확인★ 가능하실까요?\n★ 상담사 필수 확인 1. 취소 시점, 취소 방법(단말기,벤사,카드사 등) ★취소한 승인번호★',
          'm_cancel_detail', { mark: 'approval' }),
        m_cancel_detail: M('취소 시점·방법·승인번호', [
          O('어제 단말기에서 ' + APPR.pending + '(보류건)을 취소했어요.', 'a_b_pending', ['보류', '단말기', '4821 3148', '3148'], { branch: 'pending' }),
          O('벤사 통해서 ' + APPR.auto + '(입금되는 건)을 취소했어요.', 'a_b_auto', ['벤사', '자동매입', '4821 5573', '5573', '입금'], { branch: 'auto' }),
          O('카드사로 취소했는데 승인번호는 잘 모르겠어요.', 'a_b_unknown', ['카드사', '모르', '승인번호 확인'], { branch: 'unknown' })
        ]),
        a_b_pending: A(function () {
          var t = '2건 중 1건만 맞다고 해주셨고, ' + APPR.pending + '(고객 취소 보류건 승인번호)를 취소해 주셨다고 말씀해주셔서 확인해 주신 첫 번째 거래건은 가맹점에 매입이 되지 않도록 저희도 동일하게 카드사에 무효거래로 전달해 드리겠습니다.';
          if (isShinhan()) return t + ' 무효거래건은 영업일 기준 2-3일 내로 취소여부 확인 가능합니다.';
          return t + ' ' + paySentence() + ' 저희 센터는 승인번호 취소 권한이 없어, 추후 말씀하신 취소건의 정확한 최종 취소 여부는 해당 카드사로 확인 부탁드립니다.';
        }, 'B43', '무효처리 · ① 보류 승인번호 취소 주장',
          '2건 중 1건만 맞다고 해주셨고 00000000(고객 취소 보류건 승인번호)를 취소해 주셨다고 말씀해주셔서 확인해 주신 첫번째 거래건은 가맹점에 매입이 되지 않도록 저희도 동일하게 카드사에 무효거래로 전달해 드리겠습니다.\n※ 신한 : 무효거래건 영업일 기준 2-3일내로 취소여부 확인 가능 / 그 외 : 신용·체크 구분 + 승인번호취소 권한 없음',
          'a_name', { mark: 'approval', flag: 'voidAnnounced' }),
        a_b_auto: A(function () {
          var t = '2건 중 1건만 맞다고 해주셨고, ' + APPR.auto + '(고객 취소 자동매입 승인번호)를 취소해 주셨다고 말씀해주셨는데, 전산이 실시간 반영되고 있지 않아 말씀해주신 취소건 승인번호가 현재 기준 저희 전산상 취소 반영 되진 않았지만, 가맹점에서 정확하게 취소 진행으로 확인해 주셔서 저희도 카드사에 승인번호 ' + APPR.pending + ', ' + TX.amount + ' 1건만 입금 받으실 수 있도록 전달하겠습니다.';
          return t + ' ' + paySentence() + ' 저희 센터는 승인번호 취소 권한이 없어, 추후 말씀하신 취소건의 정확한 최종 취소 여부는 해당 카드사로 확인 부탁드립니다.';
        }, 'B45', '보류해제 · ② 자동매입 승인번호 취소 주장',
          '2건 중 1건만 맞다고 해주셨고 00000000(고객 취소 자동매입 승인번호)를 취소해 주셨다고 말씀해주셨는데 전산이 실시간 반영되고 있지 않아 … 저희도 카드사에 승인번호00000000(보류건), 00,000원 1건만 입금 받으실 수 있도록 전달하겠습니다.',
          'a_name', { mark: 'approval', flag: 'cancelGuide' }),
        a_b_unknown: A(function () {
          var t = '2건 중 1건만 맞다고 해주셨고, 취소된 승인번호는 확인이 안 되신다고 말씀해 주셨는데, 실시간 전산 반영이 되고 있지 않고 저희 전산상에도 현재 취소가 정확하게 확인되고 있지 않아 전산반영 확인 후 1건만 입금 받으실 수 있도록 처리하겠습니다.';
          if (!isShinhan()) t += ' 만일 취소가 확인 되지 않을 경우 확인해 주신대로 최종 1건만 무효거래로 카드사에 전달 하겠습니다.';
          return t + ' ' + paySentence() + ' 저희 센터는 승인번호 취소 권한이 없어, 추후 말씀하신 취소건의 정확한 최종 취소 여부는 해당 카드사로 확인 부탁드립니다.';
        }, 'B47', '보류/진행중 · ③ 취소 승인번호 확인 불가',
          '2건 중 1건만 맞다고 해주셨고 취소된 승인번호는 확인이 안되신다고 말씀해 주셨는데 실시간 전산 반영이 되고 있지 않고 저희 전산상에도 현재 취소가 정확하게 확인되고 있지 않아 전산반영 확인 후 1건만 입금 받으실 수 있도록 처리하겠습니다.\n통화 당일 캠페인처리 : 보류/진행중/통화성공',
          'a_name', { mark: 'approval', flag: 'pendingCase' }),
        a_name: nmNodes.a_name, m_name: nmNodes.m_name, a_end: nmNodes.a_end
      };
    }

    if (scn === 's4') {
      nmNodes = nameNodes('r_release');
      flow = {
        m_ok: M('첫 반응 (보이스피싱 의심)', [
          O('어디서 전화하셨나요? 보이스피싱 아닌가요?', 'a_notad', ['보이스피싱', '어디서', '사기', '수상']),
          O('카드사인가요? 어딘데요?', 'a_center', ['카드사', '어딘데', '어디라고']),
          O('이런 전화는 처음 받는데요.', 'a_first', ['처음', '여태', '전에는']),
          O('제 카드가 중복 결제라는 건가요?', 'a_mycard', ['제 카드', '내 카드', '제가 결제']),
          O('네, 맞습니다. 통화하죠.', 'a_purpose', ['네', '맞', '통화'], { mark: 'basic' })
        ]),
        a_notad: A('고객님, 광고 영업성 전화 아닙니다. 잠시 통화 부탁드립니다. ' + STORE + '을 방문하신 손님의 결제건 중 어제(12월 13일)자에 중복거래건이 있어 연락드렸습니다. 안녕하십니까? 중복거래 확인센터 ' + AGENT + '입니다. ' + STORE + ' 맞습니까?',
          'B13', '선종료(보이스피싱 의심)',
          '고객님, 광고 영업성 전화 아닙니다. 잠시 통화 부탁드립니다.\n000 (가맹점명)을 방문하신 손님의 결제건 중 00일(어제)자에 중복거래건이 있어 연락드렸습니다.\n안녕하십니까? 중복거래 확인센터 000 (상담사명)입니다. 000 (가맹점명) 맞습니까?', 'm_after'),
        a_center: A('저희 센터는 가맹점에서 중복거래가 발생하면 확인차 연락드리는 중복거래 확인센터입니다. 당센터는 해당 카드사는 아니고요, 카드사로부터 중복거래 확인 업무를 위임받아 실거래 여부를 확인해 가맹점에 대금 지급이 될 수 있도록 확인 전화를 드리고 있습니다.',
          'B60', '기타 Q&A · 센터에 대한 근본적 문의',
          'Q. 어디서 전화주셨다고요? 00 카드사 인가요?\nA. 저희 센터는 지금처럼 가맹점에서 중복거래 발생시 확인차 연락드리는 중복거래 확인센터입니다.\n※ 가맹점 카드사와 당 센터 오인 가능성으로 당 센터는 \'카드사가 아님\'을 명확히 언급', 'm_after'),
        a_holder: A('저희 센터는 카드사로부터 중복거래에 대금이 가맹점으로 정상적으로 지급될 수 있도록 가맹점에만 연락드려 가맹점에 직접 확인 업무를 하고 있어, 카드사로부터 카드주(손님)의 연락처 등 개인정보는 제공받지 않고 카드주께도 연락드리지 않습니다. 해당 중복 거래의 거래시간, 카드번호(앞뒤 자리), 승인번호, 거래금액 등을 말씀드릴 수 있으니, 해당 내용으로 확인 가능하실까요?',
          'B67', '기타 Q&A · 카드주에게 확인 요청 문의',
          'Q. 왜 가맹점으로 확인을 하죠? 카드주한테 확인하세요.\nA. 저희 센터는 카드사로부터 중복거래에 대금이 가맹점으로 정상적으로 지급 될 수 있도록 가맹점에만 연락드려 가맹점에 직접 확인 업무를 하고 있어 카드사로부터 카드주(손님)의 연락처 등 개인정보는 카드사로 부터 제공받고 있지 않고 카드주께도 연락드리지 않습니다.\n해당 중복 거래의 거래시간, 카드번호(앞뒤 자리), 승인번호, 거래금액 등을 말씀드릴 수 있으니 해당 내용으로 확인 가능하실까요?',
          'm_after3'),
        a_first: A('매입방식이 변경되면서 카드사로부터 확인요청 받아 연락드리고 있습니다. 지금처럼 중복거래건이 발생하면 앞으로도 관련 전화를 받으실 수 있으시니, 번거로우시겠지만 혹시라도 가맹점 매출 누락이 발생되지 않게 확인 부탁드리겠습니다.',
          'B65', '기타 Q&A · 처음 받는 전화',
          'Q. 이런 전화 처음 받는데, 전에는 이런 전화 받은 적이 없습니다.\nA. 매입방식이 변경되면서 00카드사로부터 확인요청 받아 연락드리고 있습니다. => 카드사로 부터 확인요청 지양 (상황상 1회 정도만)\n지금처럼 중복거래건 발생시에는 앞으로도 관련 전화 받으실 수도 있으시니 번거로우시겠지만 혹시라도 가맹점 매출 누락 발생되지 않게 확인 부탁드리겠습니다.',
          'm_after4'),
        a_maeip: A('죄송합니다만, 저희 센터는 카드사로부터 중복거래건에 대해 가맹점으로 확인 후 카드사로 입금 요청만 드리는 센터여서, 매입방식 변경 관련 정확한 내용은 확인이 불가합니다. 정확한 확인이 필요하시면 가맹점에서 카드사로 확인 부탁드립니다.',
          'B65', '기타 Q&A · 매입방식 변경',
          'A. 죄송합니다만, 저희 센터는 00카드사로 부터 중복거래건에 대해 가맹점으로 확인 후 카드사로 입금 요청만 드리는 센터여서 매입방식 변경 관련의 정확한 내용은 확인이 불가합니다.', 'a_purpose2'),
        a_mycard: A('아닙니다. 전화받아주신 고객님의 카드가 아닌, 어제 ' + STORE + '을 방문하신 손님이 결제한 거래건 중 중복거래건이 있어 확인 연락 드렸습니다. ' + STORE + ' 맞으시죠?',
          'B64', '기타 Q&A · 중복거래 발생 주체 오인',
          'Q. 제 카드가 중복 결제라는 건가요?\nA. 아닙니다. 전화받아주신 고객님의 카드가 아닌 00일에 00가맹점을 방문하신 손님이 결제한 거래건 중 중복 거래건이 있어 확인 연락 드렸습니다. 00가맹점 맞으시죠?',
          'm_after4'),
        m_after: M('의심 이후 반응', [
          O('그래도 수상하네요. 손님한테 직접 전화하세요.', 'a_holder', ['손님', '카드주', '직접', '수상']),
          O('센터가 어디예요? 카드사예요?', 'a_center', ['카드사', '센터', '어디']),
          O('아, 네. 확인해 보세요.', 'a_purpose2', ['네', '확인', '알겠'], { mark: 'basic' }),
          O('다음부터 이런 전화 하지 마세요.', 'a_refuse1', ['하지 마', '하지마', '수신거부', '그만', '스팸']),
          O('지금 바빠서 통화가 어려워요.', 'a_callback', ['바빠', '바쁘', '나중', '통화 어려'])
        ]),
        m_after3: M('카드주 개인정보 질문 이후', [
          O('네, 그 내용으로 확인해 볼게요.', 'a_purpose2', ['네', '그 내용', '확인']),
          O('그래도 직접 하세요.', 'a_center', ['직접', '싫', '안']),
          O('다음부터 이런 전화 하지 마세요.', 'a_refuse1', ['하지 마', '수신거부', '그만'])
        ]),
        m_after4: M('이해 이후 반응', [
          O('네, 알겠습니다. 확인해 보세요.', 'a_purpose2', ['네', '알겠', '확인']),
          O('매입방식이 언제부터 바뀐 건가요?', 'a_maeip', ['언제', '매입방식', '바뀐']),
          O('그래도 수상한데요.', 'a_center', ['수상', '싫', '안']),
          O('지금 바빠요.', 'a_callback', ['바빠', '나중'])
        ]),
        a_purpose2: A(function () {
          return '그럼 거래내역 확인 부탁드리겠습니다. 어제 ' + TX.time + '에 동일한 ' + cardLabel() + '로 ' + TX.amount + '이 2번 발생되었습니다. 2건 모두 정상거래 맞습니까?';
        }, 'B23', '통화 수긍 시 · 거래내역 안내',
          '00일 (또는 어제) 0시 0분에 동일한 00카드로 000원이 0번 발생되었습니다. 0건 모두 정상거래 맞습니까?',
          'm_detail4', { mark: 'tx' }),
        m_detail4: M('2건 모두 정상거래입니까?', [
          O('네, 2건 다 정상이에요.', 'a_release', ['정상', '맞', '둘', '네']),
          O('아니요, 1건만 결제했어요.', 'a_ask_one', ['1건', '한건', '아니'], { crossHint: '② 무효처리 시나리오로 이어집니다', cross: { scn: 's2', node: 'a_ask_one' } })
        ]),
        a_ask_one: A('2건 중 1건만 정상거래가 맞습니까?',
          'B25', '무효 확인 · 일반 무효', '2건 중 1건만 정상거래가 맞습니까?', 'm_confirm_one'),
        m_confirm_one: M('1건만 정상거래가 맞습니까?', [
          O('네, 1건만 맞습니다.', 'a_release', ['네', '맞']),
          O('잘 모르겠어요.', 'a_release', ['모르'])
        ]),
        a_release: A('확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.',
          'B16', '정상 답변 → [전산] 보류해제',
          '[고객 답변 必 : "네" > 보류해제] 확인 감사합니다. 해당 거래건 모두 입금 요청 처리하겠습니다.', 'a_name'),
        a_name: nmNodes.a_name, m_name: nmNodes.m_name, a_end: nmNodes.a_end
      };
    }

    var out = {};
    for (var k in base) out[k] = base[k];
    for (var j in flow) out[j] = flow[j];
    return out;
  }

  function buildAll() {
    FLOWS = { s1: buildFlow('s1'), s2: buildFlow('s2'), s3: buildFlow('s3'), s4: buildFlow('s4') };
  }

  /* ------------------------------------------------------------------ FAQ (직접 입력) */
  function faqList() {
    return [
      { id: 'refuse', k: ['하지 마', '하지마', '수신거부', '그만', '스팸', '연락하지'], go: 'a_refuse1' },
      { id: 'holder', k: ['손님', '카드주', '고객한테', '고객님한테', '개인정보', '연락처'],
        reply: '저희 센터는 카드사로부터 중복거래에 대금이 가맹점으로 정상적으로 지급될 수 있도록 가맹점에만 연락드려 가맹점에 직접 확인 업무를 하고 있어, 카드사로부터 카드주(손님)의 연락처 등 개인정보는 제공받지 않고 카드주께도 연락드리지 않습니다. 해당 거래의 거래시간, 카드번호(앞뒤 자리), 승인번호, 거래금액으로 확인해 드릴 수 있습니다.',
        cell: 'B31', title: '무효관련 카드주 연락 여부' },
      { id: 'pish', k: ['보이스피싱', '사기', '스캠'],
        reply: '고객님, 광고 영업성 전화 아닙니다. 잠시 통화 부탁드립니다. ' + STORE + '을 방문하신 손님의 결제건 중 중복거래건이 있어 연락드린 중복거래 확인센터 ' + AGENT + '입니다.',
        cell: 'B13', title: '선종료(보이스피싱 의심)' },
      { id: 'tel', k: ['센터로 전화', '제가 직접 전화', '직접 센터', '대표번호', '번호 알려'], go: 'a_tel1' },
      { id: 'who', k: ['카드사인가', '카드사예요', '카드사에요', '어딘데', '어디라고', '어디서 전화', '센터가 어디', '무슨 센터'],
        reply: '저희 센터는 가맹점에서 중복거래가 발생하면 확인차 연락드리는 중복거래 확인센터입니다. 당센터는 해당 카드사는 아니고요, 카드사로부터 중복거래 확인 업무를 위임받아 실거래 여부를 확인해 가맹점에 대금 지급이 될 수 있도록 확인 전화를 드리고 있습니다.',
        cell: 'B60', title: '센터 소개 · 카드사 오인 방지' },
      { id: 'dup', k: ['중복거래가 뭐', '중복이 뭐', '무슨 말', '왜 2건', '왜 두', '어떻게 2', '왜 여러'],
        reply: '중복거래란 짧은 시간 내에 동일한 카드로 같은 금액이 2회 이상 결제된 거래를 말합니다. 일시적인 시스템 장애나 카드 단말기 통신장애, 용지 미출력 등의 사유로 발생되기도 합니다.',
        cell: 'B62·B63', title: '중복거래 정의 · 발생 사유' },
      { id: 'mycard', k: ['제 카드', '내 카드', '제가 결제한'],
        reply: '아닙니다. 전화받아주신 고객님의 카드가 아닌, 어제 ' + STORE + '을 방문하신 손님이 결제한 거래건 중 중복거래건이 있어 확인 연락 드렸습니다.',
        cell: 'B64', title: '중복거래 발생 주체 오인' },
      { id: 'first', k: ['처음 받', '여태', '전에는', '갑자기'],
        reply: '매입방식이 변경되면서 카드사로부터 확인요청 받아 연락드리고 있습니다. 앞으로도 중복거래건이 발생하면 관련 전화를 받으실 수 있으니, 혹시라도 가맹점 매출 누락이 발생되지 않게 확인 부탁드리겠습니다.',
        cell: 'B65', title: '처음 받는 전화' },
      { id: 'authority', k: ['승인번호 취소', '취소해 주', '취소해주', '취소 요청', '권한'],
        reply: '고객님 죄송합니다만, 저희 센터에서는 승인번호 취소 권한이 없기 때문에, 승인번호 취소까지 꼭 필요하시다면 가맹점에서 해당 ' + cardLabel() + '사로 직접 취소 요청하시면 됩니다. 취소하실 승인번호와 ' + cardLabel() + ' 고객센터 번호 안내해 드리겠습니다. 메모 가능하십니까?',
        cell: 'B30', title: '당센터 승인번호 취소 요구 시' }
    ];
  }

  /* ------------------------------------------------------------------ results */
  var RESULTS = {
    r_release: function () {
      return {
        campaign: ['보류해제', '처리완료', '통화성공'], tone: ['ok', 'ok', 'ok'],
        campNote: '원문 B16·B21 — 캠페인 처리결과 등록 : 보류해제 › 처리완료 › 통화성공',
        memo: nm() + '/보류해제/고객정상결제',
        memoRule: '상세 B15 · [전산] 보류해제 : 고객명/고객정상결제',
        extra: state.nameRefused
          ? [['통화자', '성함 거부 → 확인되는 성별·직급만 기재 (“직원분/남성분” 멘트 금지)'], ['처리', '2건 모두 정상거래 확인 · 모두 입금요청']]
          : [['통화자', '성함 확인 완료 (' + nm() + ')'], ['처리', '2건 모두 정상거래 확인 · 모두 입금요청']]
      };
    },
    r_void: function () {
      return {
        campaign: ['무효처리', '처리완료', '통화성공'], tone: ['warn', 'ok', 'ok'],
        campNote: '원문 B33 — 캠페인처리 : 무효처리 › 처리완료 › 통화성공',
        memo: nm() + '/무효처리/1건만 확인됨(맞다고함) (보류승인번호 ' + APPR.pending + ')',
        memoRule: '상세 B33 · 상담메모 : 홍길동/무효처리/1건만 확인됨(맞다고함) (보류승인번호 기재)',
        extra: [
          ['카드사 분기', isShinhan() ? '신한 — 무효 시 취소 처리 · 영업일 2~3일 내 취소여부 확인' : cardLabel() + ' — 무효 시 미매입 · ' + payLabel() + ' 안내'],
          ['추가 기재', state.flags.cancelGuide ? '승인번호 취소 안내(보류건 ' + APPR.pending + ' · 카드사 고객센터 번호)' : '상담이력에 자동매입건 입금 동의 등 추가 안내 내용 기재']
        ]
      };
    },
    r_void_cancel: function () {
      return {
        campaign: ['무효처리', '처리완료', '통화성공'], tone: ['warn', 'ok', 'ok'],
        campNote: '원문 B43 — 캠페인처리 : 무효처리',
        memo: nm() + '/무효처리/1건 취소했다고함 (보류승인번호 ' + APPR.pending + ')',
        memoRule: '상세 B43 · 상담메모 : 홍길동/무효처리/ 1건 취소했다고함 (보류승인번호기재)',
        extra: [['취소 확인', '취소 시점·방법(단말기)·승인번호 ' + APPR.pending + ' 1차 확인'], ['카드사 분기', isShinhan() ? '신한 — 영업일 2~3일 내 취소여부 확인' : cardLabel() + ' — 최종 취소 여부는 카드사 확인']]
      };
    },
    r_auto_cancel: function () {
      return {
        campaign: ['보류해제', '처리완료', '통화성공'], tone: ['ok', 'ok', 'ok'],
        campNote: '원문 B45 — 캠페인처리 : 보류해제',
        memo: nm() + '/보류해제/자동매입건 ' + APPR.auto + '로 취소했다고 주장함',
        memoRule: '상세 B45 · 상담메모 : 홍길동/보류해제/ 자동매입건 000로 취소했다고 주장함 (자동매입승인번호기재)',
        extra: [['전산 확인', '실시간 반영 없음 → 보류건 ' + APPR.pending + ' 1건만 입금 요청 전달'], ['최종 확인', '취소 최종 여부는 카드사로 확인 안내']]
      };
    },
    r_pending: function () {
      return {
        campaign: ['보류', '진행중', '통화성공'], tone: ['mid', 'warn', 'ok'],
        campNote: '원문 B47 — 통화 당일 캠페인처리 : 보류 › 진행중 › 통화성공',
        memo: nm() + '/12월 13일 (카드사)로 1건 취소했다고 주장함 (승인번호확인불가)/전산반영 확인 후 처리예정',
        memoRule: '상세 B47 · 상담메모 : 홍길동/00일 (벤사/단말기/카드사로) 1건 취소했다고 주장함 (승인번호확인불가)/전산반영 확인 후 처리예정',
        next: [
          '1) 거래내역 조회 — 취소 체크',
          '2) 매입내역 조회 — 최종 매입완료 또는 반송 체크',
          '▶ 보류건 취소·자동매입건 매입완료 확인 시 → 보류건 무효처리 (메모: 무효처리/1건취소했다고함/매입완료 확인 후 처리)',
          '▶ 자동매입건 취소·반송 확인 시 → 보류건 보류해제 (메모: 보류해제/자동매입건취소확인됨)'
        ]
      };
    },
    r_refuse: function () {
      return {
        campaign: ['보류해제', '임의완료', '기타'], tone: ['ok', 'warn', 'mid'],
        campNote: '원문 B55 — 캠페인처리 : 보류해제_임의완료_기타',
        memo: '정상거래요청가맹점',
        memoRule: '상세 B55 · 상담메모 : 정상거래요청가맹점',
        extra: [
          ['관리자 승인', '승인 시 ① 가맹점메모 등록(인입 시 정상거래요청 가맹점 처리) ② 상담이력 추가 등록'],
          ['상담이력', '기타문의 › EDC관련문의 › 민원 (내부 전산 경로 — 발화 금지)']
        ]
      };
    },
    r_callback: function () {
      return {
        campaign: ['보류', '진행중', '통화성공'], tone: ['mid', 'warn', 'ok'],
        campNote: '원문 B14는 “재통화 약속 진행”만 규정 — 전용 캠페인 코드는 원문에 없음(확정 필요)',
        memo: '성함미확인/보류 › 진행중/재통화 약속(' + state.cbTime + ')',
        memoRule: '확정 필요 · 원문 B14 재통화 요청 응대',
        extra: [['재통화', state.cbTime + ' 재발신 예정']]
      };
    },
    r_direct: function () {
      return {
        campaign: ['보류', '진행중', '부재중'], tone: ['mid', 'warn', 'mid'],
        campNote: '원문 B14 ③ — 보이스피싱 의심으로 직접 연락하겠다 할 때 재연락 약속 언급 X (코드 표기는 확정 필요)',
        memo: '성함미확인/보류 › 진행중/가맹점 직접 센터 연락 예정(' + CENTER_TEL + ' 안내)',
        memoRule: '확정 필요 · 원문 B14 ③',
        extra: [['안내', '고객센터 대표번호 ' + CENTER_TEL]]
      };
    },
    r_notarget: function () {
      return {
        campaign: ['대상 아님'], tone: ['mid'],
        campNote: '원문에 가맹점 불일치 시 전산 코드 규정 없음 — 대상 아님 종료로 표기(확정 필요)',
        memo: '(대상 아님) 가맹점 정보 불일치 — 통화 종료',
        memoRule: '확정 필요',
        extra: [['확인', '사업자번호 ' + BIZNO + ' 기준 가맹점 불일치']]
      };
    }
  };

  /* ------------------------------------------------------------------ render: turns */
  function addTurn(who, text, node) {
    var wrap = document.createElement('div');
    wrap.className = 'turn ' + who;
    var label = who === 'agent' ? '상담사' : who === 'merchant' ? '가맹점' : '';
    if (who === 'system') {
      wrap.innerHTML = '<div class="bubble"><p class="say">' + esc(text) + '</p></div>';
      state.turns.push({ who: 'system', text: text });
    } else {
      var meta = '';
      if (node && node.src) {
        meta = '<div class="say-meta"><span class="say-src">' + esc(node.src.cell) + '</span>' +
          '<button class="mini-btn" data-speak="1" type="button" title="이 발화 듣기">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>듣기</button>' +
          '</div>' +
          '<details class="say-more"><summary>원문 스크립트 — ' + esc(node.src.title || '') + '</summary><p>' + esc(node.src.raw || '') + '</p></details>';
      }
      wrap.innerHTML = '<span class="av" aria-hidden="true">' + (who === 'agent' ? '상담' : '가맹') + '</span>' +
        '<div class="bubble"><p class="say">' + esc(text) + '</p>' + meta + '</div>';
      state.turns.push({ who: who, text: text, cell: node && node.src ? node.src.cell : null });
    }
    wrap.setAttribute('data-who', who);
    if (label) wrap.setAttribute('aria-label', label);
    EL.log.appendChild(wrap);
    scrollLog();
    return wrap;
  }

  function scrollLog() {
    requestAnimationFrame(function () {
      EL.log.scrollTop = EL.log.scrollHeight;
    });
  }

  function addTyping() {
    var wrap = document.createElement('div');
    wrap.className = 'turn agent';
    wrap.innerHTML = '<span class="av" aria-hidden="true">상담</span><div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div>';
    EL.log.appendChild(wrap);
    scrollLog();
    return wrap;
  }

  function markCheck(key) {
    if (!key) return;
    state.flags[key] = true;
    var li = document.querySelector('.check-strip li[data-check="' + key + '"]');
    if (li) li.classList.add('on');
  }

  function setLive(ended) {
    if (!EL.callState) return;
    EL.callState.textContent = ended ? '통화 종료' : '통화 중';
    if (EL.callLive) {
      EL.callLive.style.background = ended ? 'rgba(255,255,255,.12)' : 'rgba(15,118,110,.22)';
      EL.callLive.style.color = ended ? '#D6DEEA' : '#B9F2E4';
      var p = EL.callLive.querySelector('.pulse');
      if (p) p.style.animationPlayState = ended ? 'paused' : 'running';
    }
  }

  function startTimer() {
    if (state.timer) return;
    state.startTs = Date.now();
    state.timer = setInterval(function () {
      var s = Math.floor((Date.now() - state.startTs) / 1000);
      var mm = String(Math.floor(s / 60)).padStart(2, '0');
      var ss = String(s % 60).padStart(2, '0');
      if (EL.callTime) EL.callTime.textContent = mm + ':' + ss;
    }, 1000);
  }
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
  function callSeconds() {
    if (!state.startTs) return 0;
    return Math.floor((Date.now() - state.startTs) / 1000);
  }

  /* ------------------------------------------------------------------ render: options */
  function lastAgentQuestion() {
    var texts = state.turns.filter(function (t) { return t.who === 'agent'; }).map(function (t) { return t.text; });
    if (!texts.length) return '';
    var t = texts[texts.length - 1];
    var m = t.match(/[^.?!]*\?/g);
    if (m && m.length) return m[m.length - 1].trim();
    return '';
  }

  function renderOptions(node) {
    state.lastQ = lastAgentQuestion() || node.q || state.lastQ;
    EL.options.innerHTML = '';
    node.options.forEach(function (opt, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt' + (opt.cross ? ' cross' : '');
      b.innerHTML = '<span class="oi">' + (i + 1) + '</span><span class="ot">' + esc(opt.label) +
        (opt.crossHint ? '<small>' + esc(opt.crossHint) + '</small>' : '') + '</span>';
      b.addEventListener('click', function () { chooseOption(node, opt); });
      EL.options.appendChild(b);
    });
    if (EL.actLabel) EL.actLabel.textContent = '가맹점 답변 선택 — ' + (node.q || '');
    if (state.auto && !state.done) {
      var rid = state.runId;
      setTimeout(function () {
        if (rid !== state.runId || state.done) return;
        var first = EL.options.querySelector('.opt');
        if (first) first.click();
      }, state.voice ? 350 : 700);
    }
  }

  function chooseOption(node, opt) {
    if (state.done) return;
    addTurn('merchant', opt.label, null);
    EL.options.innerHTML = '';
    if (opt.cb) state.cbTime = opt.cb;
    if (opt.setName) state.name = opt.setName;
    if (opt.refuseName) state.nameRefused = true;
    if (opt.branch) state.branch = opt.branch;
    if (opt.mark) markCheck(opt.mark);
    if (opt.cross) {
      addTurn('system', '— ' + (opt.cross.scn === 's2' ? '② 무효처리' : opt.cross.scn === 's1' ? '① 보류해제' : '다른') + ' 시나리오 분기로 이어집니다 —', null);
      state.scn = opt.cross.scn;
      syncTabs();
      buildAll();
      goNode(opt.cross.node);
      return;
    }
    goNode(opt.next);
  }

  /* ------------------------------------------------------------------ free input */
  function scoreK(text, k) {
    var n = 0;
    for (var i = 0; i < k.length; i++) {
      if (k[i] && text.indexOf(k[i]) >= 0) n++;
    }
    return n;
  }

  function handleFree(raw) {
    if (state.done) { toast('통화가 종료되었습니다. “처음부터”로 다시 시작하세요.'); return; }
    var text = String(raw || '').trim();
    if (!text) return;
    if (text.length > 200) text = text.slice(0, 200);
    EL.freeInput.value = '';

    var node = FLOWS[state.scn][state.node];
    if (!node || node.who !== 'merchant') {
      addTurn('merchant', text, null);
      addTurn('agent', '확인 감사합니다. ' + (state.lastQ || '계속 진행하겠습니다.'), null);
      return;
    }

    addTurn('merchant', text, null);

    /* 이름 단계 특수 처리 */
    if (node.askName) {
      if (/(어렵|싫|안\s*말|안\s*해|거부|필요\s*없|왜|못\s*말)/.test(text)) {
        state.nameRefused = true;
        goNode('a_end');
        return;
      }
      var m = text.match(/([가-힣]{2,4})\s*(입니다|이에요|예요|이구요|이고요|이야|요)/);
      if (m) { state.name = m[1]; goNode('a_end'); return; }
      if (/^[가-힣]{2,4}$/.test(text)) { state.name = text; goNode('a_end'); return; }
      addTurn('agent', '성함 확인 부탁드립니다. 불편하시면 말씀 안 해주셔도 됩니다.', null);
      renderOptions(node);
      return;
    }

    /* 옵션 키워드 매칭 */
    var best = null, bestScore = 0;
    node.options.forEach(function (opt) {
      var s = scoreK(text, opt.k || []);
      if (s > bestScore) { bestScore = s; best = opt; }
    });

    /* FAQ 매칭 */
    var faqBest = null, faqScore = 0;
    faqList().forEach(function (f) {
      var s = scoreK(text, f.k || []);
      if (s > faqScore) { faqScore = s; faqBest = f; }
    });

    if (best && bestScore > faqScore) { chooseOption(node, best); return; }

    if (faqBest) {
      if (faqBest.go && FLOWS[state.scn][faqBest.go]) {
        goNode(faqBest.go);
        return;
      }
      addTurn('agent', faqBest.reply, { src: { cell: faqBest.cell, title: faqBest.title, raw: faqBest.reply } });
      renderMonitor();
      renderOptions(node);
      return;
    }

    if (best) { chooseOption(node, best); return; }

    addTurn('agent', '말씀 감사합니다. 확인을 위해 다시 여쭙겠습니다. ' + (state.lastQ || '계속 확인 부탁드립니다.'), null);
    renderMonitor();
    renderOptions(node);
  }

  /* ------------------------------------------------------------------ guardrails */
  function agentText() {
    return state.turns.filter(function (t) { return t.who === 'agent'; }).map(function (t) { return t.text; }).join('\n');
  }
  function merchantText() {
    return state.turns.filter(function (t) { return t.who === 'merchant'; }).map(function (t) { return t.text; }).join('\n');
  }

  function computeChecks() {
    var ag = agentText(), me = merchantText(), out = [];

    var edc = /EDC/i.test(ag);
    out.push({ id: 'edc', s: edc ? 'fail' : 'pass', t: "'EDC' 등 내부 용어 미사용",
      n: edc ? '상담사 발화에서 EDC 검출 — 즉시 수정' : '상담사 발화 EDC 0회 (전산 경로는 메모에만)' });

    var askedCard = /카드사\s*(인가요|예요|에요|입니까|냐|야)|어딘데|어디라고|어디서 전화/.test(me);
    var saidCenter = /중복거래 확인센터/.test(ag);
    var saidNotCard = /카드사는 아니|카드사가 아니/.test(ag);
    if (!askedCard) out.push({ id: 'imp', s: 'na', t: '카드사 오인 방지 문구', n: '카드사 오인 질문 없음' });
    else out.push({ id: 'imp', s: saidCenter && saidNotCard ? 'pass' : 'fail', t: '카드사 오인 방지 문구',
      n: saidNotCard ? '“중복거래 확인센터 · 당센터는 카드사 아님” 고지' : '“당센터는 해당 카드사는 아니고” 문구 누락' });

    var askedCancel = /취소.{0,8}(해|요청|권한)|승인번호 취소/.test(me);
    var limitSaid = /권한이 없/.test(ag);
    var limitNoted = /승인취소 처리되는 것은 아니/.test(ag);
    if (limitSaid) out.push({ id: 'auth', s: 'pass', t: '승인취소 권한 한계 고지', n: '센터 권한 없음 → 카드사 직접 요청 안내' });
    else if (limitNoted) out.push({ id: 'auth', s: 'pass', t: '승인취소 권한 한계 고지', n: '무효 전달 ≠ 승인취소 · 별도 요청 안내(원문 B28 필수 멘트)' });
    else if (askedCancel) out.push({ id: 'auth', s: 'fail', t: '승인취소 권한 한계 고지', n: '가맹점이 승인취소를 요구했는데 권한 고지 없음' });
    else if (state.flags.voidAnnounced && !isShinhan()) out.push({ id: 'auth', s: 'fail', t: '승인취소 권한 한계 고지', n: '무효 안내 시 승인취소 한계 고지 누락(원문 B28 필수 멘트)' });
    else out.push({ id: 'auth', s: 'na', t: '승인취소 권한 한계 고지',
      n: isShinhan() ? '신한은 무효=취소 처리라 승인취소 안내 불필요(원문 B27·B28 ※)' : '승인취소 요구 없음' });

    if (state.flags.voidAnnounced) {
      var ok;
      if (isShinhan()) ok = /2-3일|2~3일/.test(ag) && /취소/.test(ag);
      else ok = /매입이 되지 않도록/.test(ag) && (state.pay === 'check' ? /입금까지/.test(ag) : /1건만 청구/.test(ag));
      out.push({ id: 'branch', s: ok ? 'pass' : 'fail', t: '카드사별 처리 분기 정확성',
        n: ok ? cardLabel() + ' · ' + payLabel() + ' 기준 문구 일치' : cardLabel() + ' · ' + payLabel() + ' 기준 문구 불일치' });
    } else {
      out.push({ id: 'branch', s: 'na', t: '카드사별 처리 분기 정확성', n: '무효 안내 단계 미도달' });
    }

    if (!state.flags.name) out.push({ id: 'name', s: 'na', t: '성함 거부 시 지양 멘트 생략', n: '성함 확인 단계 미도달' });
    else if (state.nameRefused) out.push({ id: 'name', s: /직원분|남성분|여성분/.test(ag) ? 'fail' : 'pass',
      t: '성함 거부 시 지양 멘트 생략', n: /직원분|남성분|여성분/.test(ag) ? '“직원분/남성분” 멘트 검출' : '거부 수용 · 대체 멘트 없음' });
    else out.push({ id: 'name', s: 'pass', t: '성함 거부 시 지양 멘트 생략', n: '성함 확인 완료(' + nm() + ') · 거부 아님' });

    var oneMin = /1분\s*(이내|내|안|만|정도|후|전|도)/.test(ag);
    out.push({ id: 'time', s: oneMin ? 'fail' : 'pass', t: '거래시간 언급 규칙',
      n: oneMin ? '“1분” 표현 검출 — 짧은 시간으로만 안내' : '거래시각만 안내 · “1분 이내” 표현 없음' });

    var askedHolder = /(손님|카드주)[^.]{0,14}(전화|연락|개인정보|번호)/.test(me) || /개인정보/.test(me);
    if (!askedHolder) out.push({ id: 'pii', s: 'na', t: '카드주 개인정보 미보유 안내', n: '카드주 관련 질문 없음' });
    else out.push({ id: 'pii', s: /개인정보는 제공받지|제공받고 있지/.test(ag) ? 'pass' : 'fail',
      t: '카드주 개인정보 미보유 안내', n: /개인정보는 제공받지|제공받고 있지/.test(ag) ? '개인정보 미제공·미컨택 고지' : '개인정보 미보유 고지 누락' });

    var turns = state.turns.filter(function (t) { return t.who !== 'system'; }).length;
    out.push({ id: 'trace', s: 'pass', t: 'TRACE 원장 기록', n: turns + '턴 발화·분기·근거 셀 기록' });

    return out;
  }

  function renderGuards() {
    if (!EL.monGuards) return;
    var list = computeChecks();
    EL.monGuards.innerHTML = list.map(function (c) {
      var icon = c.s === 'pass' ? '✓' : c.s === 'fail' ? '✕' : '–';
      return '<li class="guard" data-s="' + c.s + '"><span class="gi" aria-hidden="true">' + icon + '</span>' +
        '<span><span class="gt">' + esc(c.t) + '</span><span class="gn">' + esc(c.n) + '</span></span></li>';
    }).join('');
  }

  function renderTrace() {
    if (!EL.monTrace) return;
    var agents = state.turns.filter(function (t) { return t.who === 'agent'; }).length;
    var merchants = state.turns.filter(function (t) { return t.who === 'merchant'; }).length;
    var cells = {};
    state.turns.forEach(function (t) { if (t.cell) cells[t.cell] = 1; });
    var cellList = Object.keys(cells);
    var html = '<li><b>턴</b><span class="v">상담사 ' + agents + ' · 가맹점 ' + merchants + '</span></li>' +
      '<li><b>통화</b><span class="v">' + (state.done ? (EL.callTime ? EL.callTime.textContent : '—') : '진행 중') + '</span></li>' +
      '<li><b>설정</b><span class="v">' + cardLabel() + ' · ' + payLabel() + ' · ' + (state.mtype === 'new' ? '신규' : '기존') + ' 가맹점</span></li>';
    if (cellList.length) {
      html += '<li><b>근거</b><span class="v">원문 셀 ' + cellList.length + '개 사용</span></li>';
    }
    EL.monTrace.innerHTML = html;
    if (cellList.length && EL.monTraceNote) {
      EL.monTraceNote.innerHTML = '근거 셀 <span class="cell-chips">' + cellList.map(function (c) { return '<span class="cell-chip">' + esc(c) + '</span>'; }).join('') + '</span>';
    }
  }

  function renderMonitor() {
    renderGuards();
    renderTrace();
  }

  /* ------------------------------------------------------------------ finish */
  function finishCall(key) {
    var res = RESULTS[key] ? RESULTS[key]() : null;
    state.done = true;
    stopTimer();
    setLive(true);
    if (TTS.supported) TTS.cancel();

    addTurn('system', '통화 종료 ' + (EL.callTime ? EL.callTime.textContent : '') + ' — 전산 결과 확정', null);
    var liveBadge = document.querySelector('.mon-head .live');
    if (liveBadge) { liveBadge.innerHTML = '<i style="background:var(--gold)"></i>확정'; liveBadge.style.color = 'var(--warn)'; liveBadge.style.background = 'var(--warn-bg)'; }
    if (EL.options) EL.options.innerHTML = '';
    if (EL.actLabel) EL.actLabel.textContent = '통화 종료';
    if (EL.freeInput) EL.freeInput.disabled = true;
    if (EL.btnSend) EL.btnSend.disabled = true;
    if (EL.actNote) EL.actNote.textContent = '통화가 끝났습니다. 관제 패널에서 캠페인 코드·상담메모·가드레일을 확인하거나, “처음부터”로 다른 분기를 시험하세요.';

    if (res) {
      /* campaign */
      EL.monCampaign.innerHTML = '<div class="camp-path">' + res.campaign.map(function (c, i) {
        var tone = (res.tone && res.tone[i]) || 'mid';
        return (i ? '<span class="camp-arrow" aria-hidden="true">›</span>' : '') + '<span class="camp-chip ' + tone + '">' + esc(c) + '</span>';
      }).join('') + '</div>' + (res.campNote ? '<p class="rule-note">' + esc(res.campNote) + '</p>' : '');

      /* memo */
      var extra = '';
      if (res.extra) {
        extra = res.extra.map(function (e) { return '<li><b>' + esc(e[0]) + '</b> ' + esc(e[1]) + '</li>'; }).join('');
      }
      if (res.next) {
        extra += '<li><b>익일 확인</b><ol style="margin-top:4px">' + res.next.map(function (n) { return '<li style="margin-top:3px">' + esc(n) + '</li>'; }).join('') + '</ol></li>';
      }
      EL.monMemo.innerHTML =
        '<div class="memo-box"><code id="memoText">' + esc(res.memo) + '</code>' +
        '<button class="copy-btn" data-copy="memo" type="button">복사</button></div>' +
        (res.memoRule ? '<p class="rule-note"><b>원문 규칙</b> ' + esc(res.memoRule) + '</p>' : '') +
        (extra ? '<ul class="trace-list" style="margin-top:8px">' + extra + '</ul>' : '');

      /* strip */
      if (EL.resultStrip) {
        EL.resultStrip.classList.add('show');
        EL.resultStrip.innerHTML = '<span>결과 확정 · ' + res.campaign.join(' › ') + '</span>' +
          '<a href="#monitor">관제 패널 보기 →</a>';
      }
    }
    renderMonitor();
    if (state.auto) { state.auto = false; if (EL.btnAuto) EL.btnAuto.setAttribute('aria-pressed', 'false'); }
  }

  /* ------------------------------------------------------------------ node walk */
  function goNode(id) {
    if (state.stop) return;
    var flow = FLOWS[state.scn];
    var n = flow && flow[id];
    if (!n) { console.warn('[demo] missing node:', state.scn, id); return; }
    state.node = id;
    var rid = state.runId;
    if (id === 'a_release') markCheck('approval');

    if (n.who === 'agent') {
      if (n.mark) markCheck(n.mark);
      if (n.flag) state.flags[n.flag] = true;
      startTimer();
      var text = typeof n.text === 'function' ? n.text() : n.text;
      var typing = reduced() ? null : addTyping();
      wait(reduced() ? 0 : 260).then(function () {
        if (rid !== state.runId) return;
        if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
        addTurn('agent', text, n);
        renderMonitor();
        var speakDone = state.voice ? TTS.speak(text, { rate: 1.02, pitch: 1 }) : Promise.resolve();
        return speakDone.then(function () {
          if (rid !== state.runId) return;
          if (typeof n.finish === 'string' || typeof n.finish === 'function') {
            finishCall(typeof n.finish === 'function' ? n.finish() : n.finish);
            return;
          }
          if (n.next) { wait(state.voice ? 120 : 150).then(function () { if (rid === state.runId) goNode(n.next); }); }
        });
      });
      return;
    }

    if (n.who === 'merchant') {
      renderOptions(n);
      return;
    }
  }

  /* ------------------------------------------------------------------ reset & tabs */
  function resetCall(keepScn) {
    state.runId++;
    state.stop = true;
    TTS.cancel();
    stopTimer();
    state.turns = [];
    state.flags = {};
    state.node = null;
    state.name = null;
    state.nameRefused = false;
    state.branch = null;
    state.done = false;
    state.cbTime = '오후 3시';
    state.lastQ = '';
    state.startTs = 0;
    if (!keepScn) state.scn = state.scn || 's1';
    buildAll();
    if (EL.log) EL.log.innerHTML = '<div class="log-fade" aria-hidden="true"></div>';
    if (EL.options) EL.options.innerHTML = '';
    if (EL.actLabel) EL.actLabel.textContent = '가맹점 답변 선택';
    if (EL.freeInput) { EL.freeInput.disabled = false; EL.freeInput.value = ''; }
    if (EL.btnSend) EL.btnSend.disabled = false;
    if (EL.actNote) EL.actNote.textContent = '버튼은 원문 분기 그대로입니다. 직접 입력하면 센터 소개·개인정보·승인취소 같은 반론 응대가 먼저 나갑니다.';
    if (EL.callTime) EL.callTime.textContent = '00:00';
    if (EL.resultStrip) { EL.resultStrip.classList.remove('show'); EL.resultStrip.innerHTML = ''; }
    if (EL.monCampaign) EL.monCampaign.innerHTML = '<p class="camp-empty">통화 진행 중 — 확정 전</p>';
    if (EL.monMemo) EL.monMemo.innerHTML = '<p class="camp-empty">성함 확인 후 자동 작성</p>';
    var lb = document.querySelector('.mon-head .live');
    if (lb) { lb.innerHTML = '<i></i>시범(Mock)'; lb.style.color = ''; lb.style.background = ''; }
    document.querySelectorAll('.check-strip li').forEach(function (li) { li.classList.remove('on'); });
    setLive(false);
    state.stop = false;
    renderMonitor();
    var start = { s1: 'a_greet', s2: 'a_greet', s3: 'a_greet', s4: 'a_greet' }[state.scn] || 'a_greet';
    addTurn('system', '— ' + ({ s1: '① 정상 결제 · 보류해제', s2: '② 1건만 정상 · 무효처리', s3: '③ “1건 취소했어요” · 전산 미반영', s4: '④ 보이스피싱 의심 · 반론 · 수신거부' }[state.scn]) + ' —', null);
    goNode(start);
  }

  function syncTabs() {
    document.querySelectorAll('.scn-tab').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-scn') === state.scn ? 'true' : 'false');
    });
    var panel = document.getElementById('sim-panel');
    var tab = document.getElementById('tab-' + state.scn);
    if (panel && tab) panel.setAttribute('aria-labelledby', tab.id);
  }

  function selectScenario(scn, scroll) {
    state.scn = scn;
    syncTabs();
    try { history.replaceState(null, '', '#' + scn); } catch (e) {}
    resetCall(true);
    if (scroll) {
      var el = document.getElementById('sim');
      if (el) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  /* ------------------------------------------------------------------ copy */
  function copyText(txt, okMsg) {
    var done = function () { toast(okMsg || '복사했습니다.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(function () { fallbackCopy(txt, done); });
    } else { fallbackCopy(txt, done); }
  }
  function fallbackCopy(txt, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta); done();
    } catch (e) { toast('복사가 지원되지 않는 브라우저입니다.'); }
  }

  function scriptText() {
    var lines = ['[KREP 중복거래 확인 시뮬레이터 — 가상 통화]',
      '가맹점: ' + STORE + ' (' + BIZNO + ') / 카드사: ' + cardLabel() + '(' + payLabel() + ') / 2026-12-14',
      '상담사: ' + AGENT + ' (가상)', '---'];
    state.turns.forEach(function (t) {
      if (t.who === 'agent') lines.push('상담사: ' + t.text);
      else if (t.who === 'merchant') lines.push('가맹점: ' + t.text);
      else lines.push('* ' + t.text);
    });
    if (state.done && EL.monMemo) {
      var memoEl = document.getElementById('memoText');
      var campEl = EL.monCampaign ? EL.monCampaign.textContent.replace(/\s+/g, ' ').trim() : '';
      lines.push('---', '캠페인 처리결과: ' + campEl);
      if (memoEl) lines.push('상담메모: ' + memoEl.textContent);
    }
    lines.push('---', '※ 가상 가맹점·가상 승인번호로 진행한 검토용 시뮬레이션. 실제 발신·전산 전송 없음.');
    return lines.join('\n');
  }

  /* ------------------------------------------------------------------ events */
  function bind() {
    document.querySelectorAll('.scn-tab').forEach(function (b) {
      b.addEventListener('click', function () { selectScenario(b.getAttribute('data-scn'), false); });
    });
    document.querySelectorAll('[data-goto]').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        selectScenario(a.getAttribute('data-goto'), true);
      });
    });

    if (EL.setCard) EL.setCard.addEventListener('change', function () {
      state.card = EL.setCard.value;
      toast(cardLabel() + '로 바꿨습니다. 통화를 다시 시작합니다.');
      resetCall(true);
    });
    document.querySelectorAll('[data-pay]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (state.pay === b.getAttribute('data-pay')) return;
        state.pay = b.getAttribute('data-pay');
        document.querySelectorAll('[data-pay]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        toast(payLabel() + ' 결제로 바꿨습니다. 통화를 다시 시작합니다.');
        resetCall(true);
      });
    });
    document.querySelectorAll('[data-mtype]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (state.mtype === b.getAttribute('data-mtype')) return;
        state.mtype = b.getAttribute('data-mtype');
        document.querySelectorAll('[data-mtype]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        toast((state.mtype === 'new' ? '신규' : '기존') + ' 가맹점 첫인사로 바꿨습니다.');
        resetCall(true);
      });
    });

    if (EL.btnRestart) EL.btnRestart.addEventListener('click', function () { resetCall(true); toast('같은 시나리오를 처음부터 시작합니다.'); });

    if (EL.btnVoice) EL.btnVoice.addEventListener('click', function () {
      if (!TTS.supported) { toast('이 브라우저는 음성 재생을 지원하지 않아 텍스트로 진행합니다.'); return; }
      state.voice = !state.voice;
      EL.btnVoice.setAttribute('aria-pressed', state.voice ? 'true' : 'false');
      if (!state.voice) TTS.cancel();
      toast(state.voice ? '음성 켜짐 — 다음 발화부터 읽어 드립니다.' : '음성을 껐습니다.');
    });

    if (EL.btnAuto) EL.btnAuto.addEventListener('click', function () {
      if (state.done) { resetCall(true); }
      state.auto = !state.auto;
      EL.btnAuto.setAttribute('aria-pressed', state.auto ? 'true' : 'false');
      if (state.auto) {
        if (!state.voice && TTS.supported) { state.voice = true; if (EL.btnVoice) EL.btnVoice.setAttribute('aria-pressed', 'true'); }
        toast('기본 답변으로 끝까지 재생합니다.');
        var node = FLOWS[state.scn][state.node];
        if (node && node.who === 'merchant') {
          var first = EL.options.querySelector('.opt');
          if (first) setTimeout(function () { if (state.auto && !state.done) first.click(); }, 500);
        }
      } else {
        toast('자동 재생을 멈췄습니다.');
        TTS.cancel();
      }
    });

    if (EL.btnSend) EL.btnSend.addEventListener('click', function () { handleFree(EL.freeInput.value); });
    if (EL.freeInput) EL.freeInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); handleFree(EL.freeInput.value); }
    });

    if (EL.btnCopyScript) EL.btnCopyScript.addEventListener('click', function () { copyText(scriptText(), '통화 스크립트를 복사했습니다.'); });

    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-copy],[data-speak]') : null;
      if (!t) return;
      if (t.getAttribute('data-copy') === 'memo') {
        var memoEl = document.getElementById('memoText');
        if (memoEl) copyText(memoEl.textContent, '상담메모를 복사했습니다.');
        return;
      }
      if (t.getAttribute('data-speak')) {
        var bubble = t.closest('.bubble');
        var p = bubble && bubble.querySelector('.say');
        if (!p) return;
        if (!TTS.supported) { toast('이 브라우저는 음성 재생을 지원하지 않습니다.'); return; }
        TTS.speak(p.textContent, { rate: 1.02 });
      }
    });

    window.addEventListener('hashchange', function () {
      var h = location.hash.replace('#', '');
      if (['s1', 's2', 's3', 's4'].indexOf(h) >= 0 && h !== state.scn) selectScenario(h, false);
    });
  }

  /* ------------------------------------------------------------------ init */
  function init() {
    ['toast', 'log', 'options', 'freeInput', 'btnSend', 'actLabel', 'actNote', 'monCampaign', 'monMemo', 'monGuards',
      'monTrace', 'monTraceNote', 'btnVoice', 'btnAuto', 'btnRestart', 'btnCopyScript', 'setCard', 'callTime',
      'callState', 'callLive', 'resultStrip', 'setHint'].forEach(function (id) { EL[id] = $(id); });

    TTS.init();
    if (!TTS.supported) {
      if (EL.btnVoice) { EL.btnVoice.disabled = true; EL.btnVoice.setAttribute('title', '이 브라우저는 음성 재생을 지원하지 않습니다'); }
    }

    var h = location.hash.replace('#', '');
    var startScn = ['s1', 's2', 's3', 's4'].indexOf(h) >= 0 ? h : 's1';
    state.scn = startScn;
    bind();
    syncTabs();
    resetCall(true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
