/**
 * Cloudflare Pages Functions - Cloudflare R2 Storage Client
 * 
 * 찬송가 버킷: dooreteam-resourse (바인딩명: R2_HYMNS)
 * 교독문 버킷: doore-resourse-kyodoke (바인딩명: R2_GYODOK)
 */

import {
  GYODOK_KEY_MAP,
  GYODOK_MIN_NO,
  GYODOK_MAX_NO,
  verifyMatchedGyodokKey,
} from './_gyodok-manifest.js';

/**
 * R2 버킷에서 찬송가 PPT 파일 조회 및 다운로드
 * @param {object} env Cloudflare Functions Environment
 * @param {string} hymnNo 3자리 0패딩 장수 (예: "003", "516")
 */
export async function getHymnFromR2(env, hymnNo) {
  const numInt = parseInt(hymnNo, 10);
  const hymnBucket =
    env.R2_HYMNS ||
    env['dooreteam-resourse'] ||
    env.dooreteam_resourse ||
    env.R2_BUCKET_HYMNS ||
    env.HYMNS;

  const candidateNames = [
    `새찬송가${hymnNo}장_normal_White.ppt`,
    `새찬송가${hymnNo}장_normal_White.pptx`,
    `새찬송가${numInt}장_normal_White.ppt`,
    `새찬송가${numInt}장_normal_White.pptx`,
    `새찬송가${hymnNo}장.ppt`,
    `새찬송가${hymnNo}장.pptx`,
    `새찬송가${numInt}장.ppt`,
    `새찬송가${numInt}장.pptx`,
    `${hymnNo}.ppt`,
    `${hymnNo}.pptx`,
    // 하위 폴더 형태로 업로드되었을 경우 대비
    `5-찬송가 PPT/새찬송가 배경 X - 16.9/새찬송가${hymnNo}장_normal_White.ppt`,
    `5-찬송가 PPT/새찬송가 배경 X - 16.9/새찬송가${hymnNo}장_normal_White.pptx`,
    `5-찬송가 PPT/새찬송가${hymnNo}장_normal_White.ppt`,
    `5-찬송가 PPT/새찬송가${hymnNo}장_normal_White.pptx`,
    `찬송가/새찬송가${hymnNo}장_normal_White.ppt`,
    `찬송가/새찬송가${hymnNo}장_normal_White.pptx`
  ];

  // 1. R2 버킷 바인딩 사용 (우선 순위 1)
  if (hymnBucket && typeof hymnBucket.get === 'function') {
    // 1-A. 후보 파일명 직접 조회
    for (const name of candidateNames) {
      const obj = await hymnBucket.get(name);
      if (obj) {
        const buffer = await obj.arrayBuffer();
        const ext = name.toLowerCase().endsWith('.pptx') ? 'pptx' : 'ppt';
        return {
          buffer,
          fileName: `새찬송가${hymnNo}장_normal_White.${ext}`,
          contentType: ext === 'pptx'
            ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
            : 'application/vnd.ms-powerpoint'
        };
      }
    }

    // 1-B. 파일명 규칙이 다를 경우 list를 통해 탐색
    if (typeof hymnBucket.list === 'function') {
      const listed = await hymnBucket.list({ limit: 1000 });
      if (listed && Array.isArray(listed.objects)) {
        const matched = listed.objects.find(o => {
          const k = o.key;
          const lower = k.toLowerCase();
          if (!lower.endsWith('.ppt') && !lower.endsWith('.pptx')) return false;
          return k.includes(`${hymnNo}장`) || k.includes(`${numInt}장`) || k.endsWith(`/${hymnNo}.ppt`) || k.endsWith(`/${hymnNo}.pptx`);
        });

        if (matched) {
          const obj = await hymnBucket.get(matched.key);
          if (obj) {
            const buffer = await obj.arrayBuffer();
            const ext = matched.key.toLowerCase().endsWith('.pptx') ? 'pptx' : 'ppt';
            return {
              buffer,
              fileName: `새찬송가${hymnNo}장_normal_White.${ext}`,
              contentType: ext === 'pptx'
                ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                : 'application/vnd.ms-powerpoint'
            };
          }
        }
      }
    }
  }

  // 2. R2 Public Access URL (r2.dev 또는 커스텀 도메인 환경변수)
  const publicUrl = env.R2_HYMNS_URL || env.R2_HYMNS_PUBLIC_URL || env.R2_PUBLIC_URL;
  if (publicUrl) {
    const base = publicUrl.replace(/\/+$/, '');
    for (const name of candidateNames) {
      try {
        const res = await fetch(`${base}/${encodeURIComponent(name)}`);
        if (res.ok) {
          const buffer = await res.arrayBuffer();
          const ext = name.toLowerCase().endsWith('.pptx') ? 'pptx' : 'ppt';
          return {
            buffer,
            fileName: `새찬송가${hymnNo}장_normal_White.${ext}`,
            contentType: ext === 'pptx'
              ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
              : 'application/vnd.ms-powerpoint'
          };
        }
      } catch (e) {}
    }
  }

  return null;
}

export { verifyMatchedGyodokKey as matchesGyodokNumber };

const PPTX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const PPT_CONTENT_TYPE = 'application/vnd.ms-powerpoint';

function buildPptxStreamResult(obj, key, lookupMethod) {
  const baseName = String(key || '').split('/').pop().trim();
  const isLegacyPpt = baseName.toLowerCase().endsWith('.ppt');
  return {
    body: obj.body,
    size: typeof obj.size === 'number' ? obj.size : null,
    etag: obj.httpEtag || null,
    matchedKey: key,
    fileName: baseName,
    contentType:
      obj.httpMetadata?.contentType ||
      (isLegacyPpt ? PPT_CONTENT_TYPE : PPTX_CONTENT_TYPE),
    lookupMethod,
  };
}

/**
 * R2 버킷(doore-resourse-kyodoke)에서 교독문 PPTX 스트림 조회
 * - 1차: 1~137번 표준 매니페스트로 O(1) 직행 get() (Class A list 호출 0회)
 * - 2차: 버킷 파일명 변경 대비 접두사("{000}번") 폴백 조회
 * - 3차: 하위 폴더 이동 대비 전체 스캔 폴백 (모든 단계에서 맨 앞 번호 이중 검증)
 *
 * @param {object} env Cloudflare Functions Environment
 * @param {number|string} gyodokNo 교독문 번호 (1~137)
 */
export async function getGyodokFromR2(env, gyodokNo) {
  const n = typeof gyodokNo === 'number' ? gyodokNo : parseInt(gyodokNo, 10);
  if (!Number.isInteger(n) || n < GYODOK_MIN_NO || n > GYODOK_MAX_NO) {
    return null;
  }

  const gyodokBucket =
    env.R2_GYODOK ||
    env['doore-resourse-kyodoke'] ||
    env.doore_resourse_kyodoke ||
    env.R2_BUCKET_GYODOK ||
    env.GYODOK;

  if (!gyodokBucket || typeof gyodokBucket.get !== 'function') {
    return null;
  }

  // 1차: O(1) 표준 키 직행 조회 (R2 Class B get 1회)
  const exactKey = GYODOK_KEY_MAP[n];
  if (exactKey && verifyMatchedGyodokKey(exactKey, n)) {
    const obj = await gyodokBucket.get(exactKey);
    if (obj) {
      return buildPptxStreamResult(obj, exactKey, 'direct');
    }
  }

  // 2차: 향후 버킷 파일 부제가 수정된 경우 대비 접두사 조회
  if (typeof gyodokBucket.list === 'function') {
    const pad3 = String(n).padStart(3, '0');
    const prefixListed = await gyodokBucket.list({ prefix: `${pad3}번`, limit: 10 });
    const prefixMatch = (prefixListed?.objects || []).find((o) =>
      verifyMatchedGyodokKey(o.key, n)
    );
    if (prefixMatch) {
      const obj = await gyodokBucket.get(prefixMatch.key);
      if (obj) {
        return buildPptxStreamResult(obj, prefixMatch.key, 'prefix-fallback');
      }
    }

    // 3차: 하위 폴더 구조로 이동된 경우 대비 전체 스캔 폴백
    const fullListed = await gyodokBucket.list({ limit: 1000 });
    const scanMatch = (fullListed?.objects || []).find((o) =>
      verifyMatchedGyodokKey(o.key, n)
    );
    if (scanMatch) {
      const obj = await gyodokBucket.get(scanMatch.key);
      if (obj) {
        return buildPptxStreamResult(obj, scanMatch.key, 'scan-fallback');
      }
    }
  }

  return null;
}
