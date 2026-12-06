/**
 * Cloudflare Pages Function - Gyodok (성시교독) PPTX Direct Stream Proxy
 * Path: /api/download-gyodok (HTTP GET)
 * Query Param:
 *   - no: 116 (or "교독문 116번", "성시교독 116편")
 *
 * Storage Source:
 * - Cloudflare R2 Bucket (doore-resourse-kyodoke, 바인딩명: R2_GYODOK)
 * - 1~137번 개별 .pptx 직접 스트리밍 (O(1) 키 직행 조회 + 이중 번호 검증)
 */

import { getGyodokFromR2 } from './_r2.js';
import {
  extractGyodokNo,
  verifyMatchedGyodokKey,
  buildContentDisposition,
  GYODOK_MIN_NO,
  GYODOK_MAX_NO,
} from './_gyodok-manifest.js';
import { checkRateLimit, getCorsHeaders, handleCorsPreflight } from './_security.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  // 1. IP 기반 요청 빈도 제한 (Rate Limiting) - 분당 최대 20회
  const rateLimitRes = checkRateLimit(request, {
    limit: 20,
    windowMs: 60 * 1000,
    apiName: 'download-gyodok',
  });
  if (rateLimitRes) return rateLimitRes;

  // 2. Strict CORS 헤더 생성
  const corsHeaders = getCorsHeaders(request);

  try {
    const url = new URL(request.url);
    const rawNo = url.searchParams.get('no');

    if (!rawNo || !rawNo.trim()) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'no(교독문 번호) 파라미터가 누락되었습니다. (예: ?no=116)',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // 예배 부수("(2부)")나 단독 성경 장수("시편 116편") 오파싱 차단
    const gyodokNo = extractGyodokNo(rawNo);
    if (gyodokNo === null) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `유효한 교독문 번호(${GYODOK_MIN_NO}~${GYODOK_MAX_NO}번)를 확인할 수 없습니다. (입력값: ${rawNo})`,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // 3. Cloudflare R2 버킷(doore-resourse-kyodoke)에서 O(1) 직행 조회 및 스트리밍
    const r2Result = await getGyodokFromR2(env, gyodokNo);
    if (!r2Result || !r2Result.body) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `교독문 ${gyodokNo}번 파일을 R2 스토리지(doore-resourse-kyodoke)에서 찾을 수 없습니다.`,
        }),
        { status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // 4. 최종 관문 이중 검증 (Double-Lock): 매칭된 키의 맨 앞 번호와 요청 번호 일치 확인
    if (!verifyMatchedGyodokKey(r2Result.matchedKey, gyodokNo)) {
      console.error(
        `[Gyodok Integrity Guard] Mismatched key "${r2Result.matchedKey}" for requested #${gyodokNo}`
      );
      return new Response(
        JSON.stringify({
          success: false,
          error: `교독문 ${gyodokNo}번 파일 무결성 검증에 실패했습니다. 관리자에게 문의해주세요.`,
        }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    const responseHeaders = {
      ...corsHeaders,
      'Content-Type': r2Result.contentType,
      'Content-Disposition': buildContentDisposition(r2Result.fileName, gyodokNo),
      'Cache-Control': 'public, max-age=86400',
      'X-Target-Gyodok-No': String(gyodokNo),
      'X-Matched-Key': encodeURIComponent(r2Result.matchedKey),
      'X-Storage-Source': 'Cloudflare-R2',
      'X-Lookup-Method': r2Result.lookupMethod || 'direct',
    };

    if (typeof r2Result.size === 'number') {
      responseHeaders['Content-Length'] = String(r2Result.size);
    }
    if (r2Result.etag) {
      responseHeaders['ETag'] = r2Result.etag;
    }

    return new Response(r2Result.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('[Gyodok Download Exception]:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || '교독문 다운로드 중 서버 오류가 발생했습니다.',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
    );
  }
}

export async function onRequestOptions(context) {
  return handleCorsPreflight(context.request);
}
