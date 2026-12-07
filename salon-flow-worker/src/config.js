// ─────────────────────────────────────────────────────────────
// SALONS — 매장별 설정 맵. 새 매장은 JSON 블록 1개만 추가하면 즉시 동작한다.
// 코드는 이 맵의 값만 읽는다(매장별 if문 금지). 상태 머신·UI·토큰은 공통.
// ─────────────────────────────────────────────────────────────

export const POLICIES = {
  // 라이브 /book 약관("확정 불가 시 100% 환불")과 정합. 기본값.
  two_choice_v1: {
    id: "two_choice_v1",
    customerRefundChoice: true,   // 1차 전부 불가 후 고객이 '새 시간 제안' 또는 '지금 환불' 선택
    replyHours: 24,               // 응답 기한 상한
    leadHours: 2,                 // 최이른 후보 - 2h 까지로 기한 단축
    unanswered: "refund_due",     // 무응답 시 처리
    round2Unavailable: "refund_due",
  },
  // 회차 2회를 매장이 반드시 거치는 실험 정책. 고객에게 즉시 환불 버튼을 주지 않는다.
  second_required_v1: {
    id: "second_required_v1",
    customerRefundChoice: false,
    replyHours: null,
    leadHours: null,
    unanswered: "manual_review",
    round2Unavailable: "refund_due",
  },
};

export const SALONS = {
  spa_heum: {
    id: "spa_heum",
    name: { en: "Spa Heum", ko: "스파 헤움" },
    timezone: "Asia/Seoul",              // 표시·입력 모두 KST 고정
    url: "https://kpassbeauty.com/book",

    // 운영
    hours: { open: "08:00", close: "24:00", lastStart: "23:30", slotMinutes: 30 },
    capacity: { perSlot: 2, spareThird: 1, perDay: 12 },   // 타임당 2명(빈 타임 3명까지)·하루 12명
    foreignWindow: {
      start: "12:00", end: "17:00", weekdaysOnly: true,
      note: {
        en: "Foreign guests are booked in the weekday 12:00–17:00 window first.",
        ko: "외국인 게스트는 평일 12:00–17:00 창구를 우선 배정합니다.",
      },
      // 12/05 통화·라이브 llms.txt 모두 17:00 (2026-12-07 정합화). 남은 확인: 오전(08:00~12:00) 대행 가능 여부.
      pendingConfirmation: "12/05 통화·llms.txt 17:00 일치 — 남은 확인은 오전(08:00~12:00) 대행 가능 여부",
    },
    referral: false,                     // 남성 고객 안내(여성 전용 매장)
    womenOnly: true,

    // 12/05 매장 확인 기준 — 자동 거절 아님. 고객 화면 안내 + 매장·운영자 표시.
    screening: {
      pregnant_under_14w: {
        label: { en: "Pregnant, under 14 weeks", ko: "임신 14주 미만" },
        shopNote: { en: "The shop cannot treat under 14 weeks.", ko: "매장 기준상 진행 불가." },
      },
      oil_aroma_allergy: {
        label: { en: "Oil or aroma allergy", ko: "오일·아로마 알레르기" },
        shopNote: { en: "The shop may need to decline.", ko: "매장 미응대 가능." },
      },
      needs_companion: {
        label: { en: "Elderly, hypertension or difficulty standing", ko: "고령·고혈압·기립 어려움" },
        shopNote: { en: "A female companion must accompany the guest.", ko: "여성 보호자 동반 필수." },
      },
    },

    policy: "two_choice_v1",             // two_choice_v1 | second_required_v1

    cancel: {
      rule: {
        en: "100% deposit refund when cancelled by the day before your visit.",
        ko: "방문 전날까지 취소하면 예약금 100% 환불.",
      },
      morningStrict: {
        en: "For morning slots (08:00–12:00) the day-before rule is strict.",
        ko: "오전(08:00–12:00) 예약은 전날 취소 규정을 엄수합니다.",
      },
    },
    // 2026-12-05 통화 확정: 예약금은 K-Pass(기복님)가 카드로 수납하고 월말에 매장과 정산한다.
    // 초기 1개월 카드수수료는 기복님 부담. (VAT 포함 여부만 매장 이사님 확인 대기 — 금액은 총액 기준)
    deposit: {
      amount: 50000,
      currency: "KRW",
      collectedBy: "kpass",              // 고객에게서 기복님이 카드로 수납(매장 직접 수납 아님)
      settlement: "month_end",           // 월말 정산(세금계산서 발행) → 매장
      cardFee: { initialMonths: 1, paidBy: "kpass" },
      vatIncluded: null,                 // 미확정 — 매장 이사님 확인 후 true/false
      note: {
        ko: "고객 예약금 5만 원은 기복님이 카드로 수납하고 월말에 매장과 정산합니다. 초기 1개월 카드수수료는 기복님 부담입니다.",
        en: "The ₩50,000 deposit is collected by K-Pass on card and settled with the venue at month end; card fees for the first month are borne by K-Pass.",
      },
    },
    fee: { amount: 990, currency: "USD" },   // K-Pass 대행료
  },

  // ── 다음 매장은 이 블록을 복사해 값만 바꾼다 (예시, 비활성) ──
  // some_other_salon: {
  //   id: "some_other_salon",
  //   name: { en: "Salon Name", ko: "매장명" },
  //   timezone: "Asia/Seoul",
  //   hours: { open: "10:00", close: "20:00", lastStart: "19:30", slotMinutes: 30 },
  //   capacity: { perSlot: 1, spareThird: 0, perDay: 8 },
  //   screening: {},
  //   policy: "two_choice_v1",
  //   cancel: { rule: { en: "...", ko: "..." } },
  //   deposit: { amount: 0, currency: "KRW" },
  //   fee: { amount: 990, currency: "USD" },
  // },
};

export function getSalon(id) {
  const s = SALONS[id];
  if (!s) throw new FlowError("unknown_salon", `Unknown salon: ${id}`);
  return s;
}

export class FlowError extends Error {
  constructor(code, message, status = 400) {
    super(message || code);
    this.code = code;
    this.status = status;
  }
}
