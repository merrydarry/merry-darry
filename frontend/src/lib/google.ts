/**
 * 구글 로그인 버튼 (Google Identity Services)
 * - 스크립트는 처음 필요할 때 한 번만 불러옴
 * - 버튼을 누르면 구글 창에서 계정을 고르고, ID 토큰(credential)이 콜백으로 도착
 * - 토큰 검증은 서버가 담당 (`POST /api/auth/google`)
 */

type CredentialResponse = { credential?: string }

type IdConfiguration = {
  client_id: string
  callback: (response: CredentialResponse) => void
  ux_mode?: 'popup' | 'redirect'
  auto_select?: boolean
  context?: 'signin' | 'signup' | 'use'
}

type ButtonConfiguration = {
  type?: 'standard' | 'icon'
  theme?: 'outline' | 'filled_blue' | 'filled_black'
  size?: 'large' | 'medium' | 'small'
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
  shape?: 'rectangular' | 'pill' | 'circle' | 'square'
  logo_alignment?: 'left' | 'center'
  width?: number
  locale?: string
}

type GoogleId = {
  initialize: (config: IdConfiguration) => void
  renderButton: (parent: HTMLElement, options: ButtonConfiguration) => void
  disableAutoSelect: () => void
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } }
  }
}

const SRC = 'https://accounts.google.com/gsi/client?hl=ko'
/** 구글이 허용하는 버튼 너비 범위 (px) */
const MIN_WIDTH = 200
const MAX_WIDTH = 400

let loading: Promise<GoogleId> | null = null
let initialisedFor = ''
let handler: ((credential: string) => void) | null = null

function load(): Promise<GoogleId> {
  const ready = window.google?.accounts?.id
  if (ready) return Promise.resolve(ready)
  if (!loading) {
    loading = new Promise<GoogleId>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SRC
      script.async = true
      const fail = () => {
        // 광고 차단·오프라인 등으로 실패한 경우: 다음 시도에서 다시 불러오도록 정리
        script.remove()
        loading = null
        reject(new Error('구글 로그인 스크립트를 불러오지 못했습니다.'))
      }
      script.onload = () => {
        const id = window.google?.accounts?.id
        if (id) resolve(id)
        else fail()
      }
      script.onerror = fail
      document.head.appendChild(script)
    })
  }
  return loading
}

/**
 * `parent` 안에 구글 로그인 버튼을 그림
 * - 로그인에 성공하면 `onCredential`에 ID 토큰 전달
 * - 반환값: 정리 함수 (이 버튼의 콜백 해제)
 */
export async function mountGoogleButton(
  parent: HTMLElement,
  options: { clientId: string; onCredential: (credential: string) => void },
): Promise<() => void> {
  const id = await load()
  // initialize는 페이지당 한 번만: 콜백은 지금 떠 있는 버튼의 것으로 연결
  if (initialisedFor !== options.clientId) {
    id.initialize({
      client_id: options.clientId,
      callback: (response) => {
        if (response.credential) handler?.(response.credential)
      },
      ux_mode: 'popup',
      auto_select: false,
      context: 'signin',
    })
    initialisedFor = options.clientId
  }
  handler = options.onCredential
  parent.replaceChildren()
  id.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'pill',
    logo_alignment: 'left',
    width: Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.floor(parent.clientWidth))),
    locale: 'ko',
  })
  return () => {
    if (handler === options.onCredential) handler = null
  }
}

/** 로그아웃할 때: 구글이 같은 계정으로 자동 로그인시키지 않도록 표시 */
export function forgetGoogleSession() {
  window.google?.accounts?.id?.disableAutoSelect()
}

/**
 * 카카오톡·인스타그램 같은 앱 안의 브라우저인지
 * - 구글은 앱 내 브라우저에서의 로그인을 막으므로 미리 안내하는 용도
 */
export function inAppBrowser(): boolean {
  return /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|Line\/|NAVER\(inapp|DaumApps|everytimeApp/i.test(navigator.userAgent)
}
