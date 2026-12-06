/**
 * Cloudflare R2 (doore-resourse-kyodoke) 개역개정판 교독문 1~137번 표준 매니페스트 및 검증 유틸
 *
 * 버킷 실측 구조:
 * - 플랫 루트 구조 (하위 폴더 없음, .zip 없음)
 * - 총 137개 .pptx 파일 (001번 ~ 137번 전건 완비)
 * - 파일명 단일 규격: "^(\\d{3})번 \\((.+)\\)\\.pptx$"
 */

export const GYODOK_MIN_NO = 1;
export const GYODOK_MAX_NO = 137;

export const GYODOK_TITLES = Object.freeze([
  '', // 1-based index padding
  '시편 1편', '시편 2편', '시편 4편', '시편 5편', '시편 8편',
  '시편 10편', '시편 13편', '시편 14편', '시편 15편', '시편 16편',
  '시편 17편', '시편 19편', '시편 23편', '시편 24편', '시편 27편',
  '시편 28편', '시편 29편', '시편 31편', '시편 32편', '시편 33편',
  '시편 34편', '시편 37편', '시편 43편', '시편 46편', '시편 47편',
  '시편 50편', '시편 51편', '시편 63편', '시편 65편', '시편 67편',
  '시편 68편', '시편 71편', '시편 72편', '시편 81편', '시편 84편',
  '시편 90편', '시편 91편', '시편 92편', '시편 95편', '시편 96편',
  '시편 97편', '시편 98편', '시편 99편', '시편 100편', '시편 103편',
  '시편 104편', '시편 105편', '시편 106편', '시편 108편', '시편 116편',
  '시편 118편', '시편 119편', '시편 121편', '시편 126편', '시편 127편',
  '시편 128편', '시편 130편', '시편 133편', '시편 136편', '시편 139편',
  '시편 142편', '시편 143편', '시편 145편', '시편 148편', '시편 149편',
  '시편 150편', '잠언 3장', '이사야 40장-1', '이사야 40장-2', '이사야 42장',
  '이사야 55장', '이사야 58장', '이사야 65장', '마태복음 5장', '마태복음 6장',
  '요한복음 1장', '요한복음 3장', '요한복음 14장', '요한복음 15장', '고린도후서 4장',
  '에베소서 4장', '빌립보서 2장', '빌립보서 4장', '히브리서 11장', '요한1서 4장',
  '요한계시록 14장', '요한계시록 21장', '세례(침례)-1', '세례(침례)-2', '세례(침례)-3',
  '성찬-1', '성찬-2', '새해-1', '새해-2', '가정주일',
  '어린이주일', '청년주일', '어버이주일', '나라사랑-1', '나라사랑-2',
  '나라사랑-3', '나라사랑-4', '나라사랑-5', '종교개혁주일', '감사절-1',
  '감사절-2', '임직식-1', '임직식-2', '헌당예배', '선교주일',
  '성서주일', '교회교육주일', '자연과환경', '이웃사랑', '구주강림-1',
  '구주강림-2', '구주강림-3', '구주강림-4', '성탄절-1', '성탄절-2',
  '주현절-1', '주현절-2', '주현절-3', '사순절-1', '사순절-2',
  '사순절-3', '사순절-4', '사순절-5', '종려주일', '고난주간-1',
  '고난주간-2', '고난주간-3', '부활절-1', '부활절-2', '성령강림-1',
  '성령강림-2', '삼위일체',
]);

/**
 * 교독문 번호(1~137)에 해당하는 R2 표준 오브젝트 키 반환
 * @param {number|string} gyodokNo
 * @returns {string|null} 예: "116번 (구주강림-2).pptx"
 */
export function getStandardGyodokKey(gyodokNo) {
  const n = typeof gyodokNo === 'number' ? gyodokNo : parseInt(gyodokNo, 10);
  if (!Number.isInteger(n) || n < GYODOK_MIN_NO || n > GYODOK_MAX_NO) return null;
  const title = GYODOK_TITLES[n];
  if (!title) return null;
  return `${String(n).padStart(3, '0')}번 (${title}).pptx`;
}

/**
 * 1~137번 표준 R2 키 맵 (O(1) 조회용)
 */
export const GYODOK_KEY_MAP = Object.freeze(
  Object.fromEntries(
    Array.from({ length: GYODOK_MAX_NO }, (_, i) => {
      const no = i + 1;
      return [no, getStandardGyodokKey(no)];
    })
  )
);

/**
 * 주보 텍스트 또는 API 파라미터에서 교독문 번호(1~137)만 안전하게 추출
 * - 예배 부수 표기("(2부)", "[1부]", "2부") 및 괄호 안 성경 장수("(시편 116편)") 오추출 방지
 * - 단독 성경 참조("시편 116편")나 범위 밖 숫자(0, 138+)는 null 반환
 *
 * @param {string|number|null|undefined} rawInput
 * @returns {number|null}
 */
export function extractGyodokNo(rawInput) {
  if (rawInput === null || rawInput === undefined) return null;
  if (typeof rawInput === 'number') {
    return Number.isInteger(rawInput) && rawInput >= GYODOK_MIN_NO && rawInput <= GYODOK_MAX_NO
      ? rawInput
      : null;
  }

  const text = String(rawInput).trim();
  if (!text) return null;

  // 0순위: 순수 숫자 문자열 ("116", "050")
  const pureNum = text.match(/^0*(\d{1,3})$/);
  if (pureNum) {
    const n = parseInt(pureNum[1], 10);
    return n >= GYODOK_MIN_NO && n <= GYODOK_MAX_NO ? n : null;
  }

  // 예배 부수 표기("(2부)", "[1부]", "2부") 제거
  const cleaned = text.replace(/[\[(]?\s*\d+\s*부\s*[\])]?/g, ' ');

  // 1순위: 명시적 "성시교독 / 교독문 / 교독" 직후의 번호 ("교독문 116번", "교독문 116편", "성시교독: 116")
  const explicitMatch = cleaned.match(/(?:성시\s*교독|교독문|교독)[\s:.\-]*(?:제\s*)?0*(\d{1,3})(?!\d)\s*(?:번|편)?/);
  if (explicitMatch) {
    const n = parseInt(explicitMatch[1], 10);
    if (n >= GYODOK_MIN_NO && n <= GYODOK_MAX_NO) return n;
  }

  // 2순위: 괄호 안의 성경 장수("(시편 116편)")를 제거한 뒤 "N번" 패턴 추출 ("050번 (시편 116편)")
  const withoutParens = cleaned.replace(/\([^)]*\)/g, ' ');
  const numWithSuffix = withoutParens.match(/(?:^|[\s:])(?:제\s*)?0*(\d{1,3})(?!\d)\s*번/);
  if (numWithSuffix) {
    const n = parseInt(numWithSuffix[1], 10);
    if (n >= GYODOK_MIN_NO && n <= GYODOK_MAX_NO) return n;
  }

  return null;
}

/**
 * R2 오브젝트 키의 맨 앞 교독문 번호가 요청 번호와 정확히 일치하는지 이중 검증
 * - 괄호 안의 시편 번호("(시편 116편)") 등 파일명 중간 숫자는 절대 매칭하지 않음
 *
 * @param {string} objectKey R2 오브젝트 키 (예: "116번 (구주강림-2).pptx")
 * @param {number|string} expectedNo 요청된 교독문 번호 (1~137)
 * @returns {boolean}
 */
export function verifyMatchedGyodokKey(objectKey, expectedNo) {
  const n = typeof expectedNo === 'number' ? expectedNo : parseInt(expectedNo, 10);
  if (!Number.isInteger(n) || n < GYODOK_MIN_NO || n > GYODOK_MAX_NO) return false;

  const baseName = String(objectKey || '').split('/').pop().trim();
  const lower = baseName.toLowerCase();
  if (!lower.endsWith('.pptx') && !lower.endsWith('.ppt')) return false;

  const m = baseName.match(/^(?:(?:개역개정판?|성시)?\s*교독문[\s_-]*)?0*(\d{1,3})(?!\d)(?:번)?(?=$|[\s_.\-(])/i);
  return m !== null && parseInt(m[1], 10) === n;
}

/**
 * RFC 5987 규격 Content-Disposition 헤더 값 생성 (한글/괄호 파일명 안전 인코딩)
 * @param {string} fileName 원본 파일명 (예: "116번 (구주강림-2).pptx")
 * @param {number} gyodokNo 교독문 번호
 * @returns {string}
 */
export function buildContentDisposition(fileName, gyodokNo) {
  const ext = String(fileName || '').toLowerCase().endsWith('.ppt') ? 'ppt' : 'pptx';
  const asciiFallback = `gyodok_${String(gyodokNo).padStart(3, '0')}.${ext}`;
  const encodedUtf8 = encodeURIComponent(fileName).replace(
    /[!'()*]/g,
    c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}
