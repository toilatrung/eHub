import { AI_PAUSED_MESSAGE, USER_INPUT_SENTINEL, planTyping } from '@ehub/shared/browserTimeline'

/**
 * Các đoạn script chạy BÊN TRONG trang của <webview> để người dùng nhìn thấy AI làm việc:
 * con trỏ "eGovAI" trượt tới phần tử, khung tô sáng, gợn sóng khi bấm, gõ từng ký tự.
 * Lớp phủ có `pointer-events: none` nên không bao giờ chặn thao tác của người dùng.
 *
 * Không dùng dấu backtick hay `${` trong script để chuỗi mẫu của TypeScript không nuốt mất.
 */

const BRAND = '#2563eb'

/** Cài (một lần) đối tượng `window.__egovai` với các hàm hiệu ứng, trả về chính nó. */
export const OVERLAY_RUNTIME = `(() => {
  if (window.__egovai && window.__egovai.v === 1) return window.__egovai;
  const ROOT_ID = '__egovai_overlay';
  const S = { v: 1, x: null, y: null, timer: null };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = () => {
    let r = document.getElementById(ROOT_ID);
    if (r) return r;
    r = document.createElement('div');
    r.id = ROOT_ID;
    r.setAttribute('aria-hidden', 'true');
    r.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;overflow:hidden;';
    r.innerHTML =
      '<div data-box style="position:fixed;left:0;top:0;width:0;height:0;border:2px solid ${BRAND};border-radius:6px;background:rgba(37,99,235,.08);box-shadow:0 0 0 4px rgba(37,99,235,.18);opacity:0;transition:left .3s ease,top .3s ease,width .3s ease,height .3s ease,opacity .25s ease;box-sizing:border-box;"></div>' +
      '<div data-cur style="position:fixed;left:0;top:0;opacity:0;transition:transform .55s cubic-bezier(.22,.8,.3,1),opacity .25s ease;will-change:transform;">' +
      '<svg width="22" height="22" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35));"><path d="M4 3l7.5 17 2.4-7.1L21 10.5z" fill="${BRAND}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>' +
      '<span style="position:absolute;left:16px;top:18px;background:${BRAND};color:#fff;font:600 11px/1 system-ui,sans-serif;padding:3px 7px;border-radius:9px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3);">eGovAI</span>' +
      '</div>';
    document.documentElement.appendChild(r);
    return r;
  };
  const place = (x, y, animate) => {
    const cur = root().querySelector('[data-cur]');
    if (!animate) cur.style.transition = 'opacity .25s ease';
    cur.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    if (!animate) { void cur.offsetWidth; cur.style.transition = 'transform .55s cubic-bezier(.22,.8,.3,1),opacity .25s ease'; }
    cur.style.opacity = '1';
    S.x = x; S.y = y;
  };
  S.glideTo = async (el) => {
    clearTimeout(S.timer);
    const r = el.getBoundingClientRect();
    const tx = Math.round(r.left + Math.min(r.width / 2, 48));
    const ty = Math.round(r.top + r.height / 2);
    if (S.x === null) place(Math.round(window.innerWidth * 0.8), Math.round(window.innerHeight * 0.85), false);
    const box = root().querySelector('[data-box]');
    box.style.left = r.left - 3 + 'px';
    box.style.top = r.top - 3 + 'px';
    box.style.width = r.width + 6 + 'px';
    box.style.height = r.height + 6 + 'px';
    box.style.opacity = '1';
    place(tx, ty, true);
    await sleep(620);
  };
  S.ripple = () => {
    if (S.x === null) return;
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:' + S.x + 'px;top:' + S.y + 'px;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid ${BRAND};background:rgba(37,99,235,.25);';
    root().appendChild(d);
    const done = () => d.remove();
    if (d.animate) {
      d.animate([{ transform: 'scale(.2)', opacity: 0.9 }, { transform: 'scale(1.8)', opacity: 0 }], { duration: 650, easing: 'ease-out' }).onfinish = done;
    } else setTimeout(done, 650);
  };
  S.release = (ms) => {
    clearTimeout(S.timer);
    S.timer = setTimeout(() => {
      const r = document.getElementById(ROOT_ID);
      if (!r) return;
      r.querySelector('[data-box]').style.opacity = '0';
      r.querySelector('[data-cur]').style.opacity = '0';
    }, ms);
  };
  S.type = async (el, text, chunk, delayMs) => {
    const editable = !!el.isContentEditable;
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = editable ? null : (Object.getOwnPropertyDescriptor(proto, 'value') || {}).set;
    const put = (v) => {
      if (editable) el.textContent = v;
      else if (setter) setter.call(el, v);
      else if ('value' in el) el.value = v;
      else el.textContent = v;
    };
    put('');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    for (let i = 0; i < text.length; i += chunk) {
      if (window.__egovaiPaused) return false;
      put(text.slice(0, i + chunk));
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text.slice(i, i + chunk), inputType: 'insertText' }));
      await sleep(delayMs);
    }
    put(text);
    return true;
  };
  window.__egovai = S;
  return S;
})()`

/** Phát tín hiệu khi người dùng (sự kiện thật, isTrusted) bấm hoặc gõ vào trang. */
export const USER_GUARD_SCRIPT = `(() => {
  if (window.__egovaiGuard) return;
  window.__egovaiGuard = true;
  const log = console.debug.bind(console);
  const fire = (e) => { if (e.isTrusted) log(${JSON.stringify(USER_INPUT_SENTINEL)}); };
  for (const t of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(t, fire, true);
})()`

export function buildPauseScript(paused: boolean): string {
  return `(() => { window.__egovaiPaused = ${paused ? 'true' : 'false'}; })()`
}

export interface PageActionResult {
  ok: boolean
  error?: string
  label?: string
  url?: string
}

const LABEL_EXPR = `(
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    el.getAttribute('placeholder') ||
    el.innerText ||
    el.value ||
    ''
  ).replace(/\\s+/g, ' ').trim().slice(0, 80)`

export function buildClickScript(selector: string, rawRef: string, effects: boolean): string {
  return `(async () => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return { ok: false, error: 'Không tìm thấy phần tử: ' + ${JSON.stringify(rawRef)} };
  const label = ${LABEL_EXPR};
  const url = window.location.href;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const fx = ${effects ? OVERLAY_RUNTIME : 'null'};
  if (fx) await fx.glideTo(el);
  if (window.__egovaiPaused) return { ok: false, error: ${JSON.stringify(AI_PAUSED_MESSAGE)} };
  if (typeof el.focus === 'function') el.focus();
  if (fx) fx.ripple();
  el.click();
  if (fx) fx.release(1800);
  return { ok: true, label, url };
})()`
}

export function buildFillScript(
  selector: string,
  rawRef: string,
  text: string,
  submit: boolean,
  effects: boolean
): string {
  const plan = planTyping(text.length)
  return `(async () => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return { ok: false, error: 'Không tìm thấy ô nhập: ' + ${JSON.stringify(rawRef)} };
  const label = ${LABEL_EXPR};
  const url = window.location.href;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const fx = ${effects ? OVERLAY_RUNTIME : 'null'};
  const val = ${JSON.stringify(text)};
  if (fx) await fx.glideTo(el);
  if (window.__egovaiPaused) return { ok: false, error: ${JSON.stringify(AI_PAUSED_MESSAGE)} };
  if (typeof el.focus === 'function') el.focus();
  if (fx) {
    fx.ripple();
    const finished = await fx.type(el, val, ${plan.chunk}, ${plan.delayMs});
    if (!finished) return { ok: false, error: ${JSON.stringify(AI_PAUSED_MESSAGE)} };
  } else {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, val);
    else if ('value' in el) el.value = val;
    else el.textContent = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (${JSON.stringify(submit)}) {
    const form = el.form || el.closest('form');
    if (form && typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else if (form) {
      form.submit();
    } else {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    }
  }
  if (fx) fx.release(1800);
  return { ok: true, label, url };
})()`
}
