import axios from 'axios';

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

export class ApiError extends Error {
  public code: string;
  public statusCode: number;

  constructor(
    code: string,
    message: string,
    statusCode: number
  ) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.name = 'ApiError';
  }
}

export const mapError = (error: unknown): ApiError => {
  if (axios.isAxiosError(error) && error.response?.data?.error) {
    const { code, message } = (error.response.data as ApiErrorResponse).error;
    return new ApiError(code, message, error.response.status);
  }

  if (axios.isAxiosError(error) && error.request) {
    return new ApiError('NETWORK_ERROR', 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng.', 0);
  }

  return new ApiError('UNKNOWN_ERROR', 'Đã xảy ra lỗi ngoài dự kiến.', 500);
};

export const getSafeMessage = (error: ApiError): string => {
  // Map specific codes to user-friendly messages if needed
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return 'Email hoặc mật khẩu chưa chính xác.';
    case 'USER_ALREADY_EXISTS':
      return 'Đã tồn tại tài khoản sử dụng email này.';
    case 'INVALID_INPUT':
      return error.message; // Backend usually provides specific field errors here
    default:
      return error.message;
  }
};
