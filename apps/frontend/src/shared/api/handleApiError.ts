import { isAxiosError } from 'axios';

/** API 호출 오류를 화면에 보여줄 수 있는 메시지의 Error로 바꿉니다. */
export function handleApiError(error: unknown): never {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message ?? error.message ?? 'Server error';

    throw new Error(message);
  }

  if (error instanceof Error) throw error;

  throw new Error('Network Error');
}
