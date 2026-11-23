/** Đăng nhập / đăng ký. Cả hai trả JWT; không có refresh token nên UI xử lý hết hạn rõ ràng. */

import { auth, session } from '../api.js';
import { esc, toast, busy } from '../ui.js';
import { go } from '../nav.js';

export async function mountAuth({ main, message = '' } = {}) {
    // Khung đăng nhập nằm ngoài #shell (shell đang ẩn thì form cũng ẩn theo).
    if (!main) main = document.getElementById('view-login') || document.getElementById('main');
    main.hidden = false;
    const shell = document.getElementById('shell');
    if (shell) shell.hidden = true;

    const draw = (mode = 'login', note = '') => {
        main.innerHTML = `
        <div class="auth-wrap">
          <div class="auth-card">
            <div class="auth-brand">
              <div class="boot-mark">VLS</div>
              <h1 style="font-size:var(--fs-l)">Sớ 24.7</h1>
              <p class="muted small" style="text-align:center">
                ${mode === 'login' ? 'Đăng nhập để soạn và in sớ.' : 'Tạo tài khoản thầy mới (dữ liệu riêng biệt).'}
              </p>
            </div>
            ${note ? `<div class="notice warn">${esc(note)}</div>` : ''}
            <form class="card stack" id="auth-form" novalidate>
              <div class="field">
                <label for="email">Email</label>
                <input id="email" name="email" type="email" autocomplete="username" required
                       inputmode="email" autocapitalize="off" spellcheck="false" />
              </div>
              <div class="field">
                <label for="password">Mật khẩu</label>
                <input id="password" name="password" type="password" required
                       autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="8" />
                <span class="hint">${mode === 'login' ? '' : 'Ít nhất 8 ký tự.'}</span>
              </div>
              <div class="field" id="confirm-field" ${mode === 'login' ? 'hidden' : ''}>
                <label for="password2">Nhập lại mật khẩu</label>
                <input id="password2" name="password2" type="password" autocomplete="new-password" />
              </div>
              <p class="err" id="auth-err" role="alert" hidden></p>
              <button class="btn btn-primary btn-block" type="submit" id="auth-submit">
                ${mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </button>
              <button class="btn btn-ghost btn-block btn-sm" type="button" id="auth-switch">
                ${mode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
              </button>
            </form>
          </div>
        </div>`;

        const form = main.querySelector('#auth-form');
        const errBox = main.querySelector('#auth-err');
        const submit = main.querySelector('#auth-submit');

        main.querySelector('#auth-switch').addEventListener('click', () => draw(mode === 'login' ? 'register' : 'login'));

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.hidden = true;
            const email = form.email.value.trim();
            const password = form.password.value;
            if (!email || !password) {
                errBox.textContent = 'Nhập email và mật khẩu.';
                errBox.hidden = false;
                return;
            }
            if (mode === 'register' && form.password2.value !== password) {
                errBox.textContent = 'Hai mật khẩu không khớp.';
                errBox.hidden = false;
                form.password2.focus();
                return;
            }
            await busy(submit, async () => {
                try {
                    if (mode === 'login') await auth.login(email, password);
                    else await auth.register(email, password);
                    main.hidden = true;
                    toast('Đã đăng nhập');
                    location.hash = '#/households';
                    if (location.hash === '#/households') window.dispatchEvent(new HashChangeEvent('hashchange'));
                } catch (err) {
                    errBox.textContent =
                        err.code === 'OFFLINE'
                            ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
                            : err.message || 'Đăng nhập thất bại';
                    errBox.hidden = false;
                }
            });
        });
        setTimeout(() => main.querySelector('#email')?.focus(), 30);
    };

    draw('login', message);
    return null;
}

export const whoLine = () => {
    const u = session.user;
    return u ? `${esc(u.email)} · ${esc(u.tenantId)}` : '';
};
