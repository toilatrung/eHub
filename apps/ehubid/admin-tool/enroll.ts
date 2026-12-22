import type { CredentialStore } from '../../../packages/core/src/main/services/ehubid/winCredential';

export interface EnrollDeps {
  credentials: CredentialStore;
  /** Mục khác của agy chặn việc đăng nhập mới (vd bản 'unified'): gỡ tạm trong lúc tạo phiên rồi trả lại. */
  others?: CredentialStore[];
  /** Đăng nhập Google qua agy; trả về email agy báo, nếu có. */
  signIn: () => Promise<string | undefined>;
  /** Phiên vừa tạo có gọi được agy không. */
  verify: () => Promise<boolean>;
  /** Hỏi quản trị viên trên máy này trước khi gửi phiên đi. */
  confirm: (question: string) => Promise<boolean>;
  upload: (ticket: string, credential: string) => Promise<string>;
}

/**
 * Tạo phiên mới cho một tài khoản Google rồi gửi lên eHub ID. Phiên đang có trên máy được cất đi
 * để buộc đăng nhập lại, và được trả về dù thành công hay thất bại.
 */
export async function enroll(deps: EnrollDeps, email: string, ticket: string): Promise<string> {
  const previous = await deps.credentials.read();
  const kept = await Promise.all(
    (deps.others ?? []).map(async (store) => ({ store, blob: await store.read() })),
  );
  await deps.credentials.delete();
  for (const { store } of kept) await store.delete();
  try {
    const signedIn = await deps.signIn();
    if (signedIn && signedIn.toLowerCase() !== email.toLowerCase()) {
      throw new Error(`Bạn vừa đăng nhập ${signedIn}, không phải ${email}. Chưa lưu gì.`);
    }
    const credential = await deps.credentials.read();
    if (!credential || !(await deps.verify())) {
      throw new Error('Đăng nhập Google chưa thành công. Chưa lưu gì.');
    }
    if (!(await deps.confirm(`Bạn vừa đăng nhập đúng tài khoản ${email}?`))) {
      throw new Error('Quản trị viên không xác nhận. Chưa lưu gì.');
    }
    return await deps.upload(ticket, credential);
  } finally {
    if (previous) await deps.credentials.write(previous);
    else await deps.credentials.delete();
    for (const { store, blob } of kept) {
      if (blob) await store.write(blob);
      else await store.delete();
    }
  }
}
