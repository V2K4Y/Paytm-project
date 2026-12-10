export type ServiceResult<T = undefined> = {
  success: boolean;
  message: string;
  status?: number;
  data?: T;
  fieldErrors?: Record<string, string>;
  retryAfter?: number;
};
