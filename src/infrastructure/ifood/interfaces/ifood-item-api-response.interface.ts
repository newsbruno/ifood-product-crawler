export interface IfoodItemApiResponse {
  status: number;
  contentType: string | null;
  retryAfter: string | null;
  payload: unknown | null;
}
