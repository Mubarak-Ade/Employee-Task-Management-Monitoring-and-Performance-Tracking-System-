// Public facade for the browser API client. Implementation is split across
// transport (http/parse/errors), session lifecycle, requests and downloads.
export { ApiError } from "./errors";
export { API_BASE, apiHttp, type ApiResult, type RequestOptions } from "./http";
export { buildQuery, type QueryParams, type QueryValue } from "./query";
export {
  apiList,
  apiRequest,
  apiRequestFull,
  requestWithMeta,
  toPaginated,
} from "./request";
export { downloadApiFile } from "./downloads";
export {
  configureSessionHandlers,
  clearLocalSession,
  getAccessToken,
  restoreSession,
  setAccessToken,
  type AuthLikeResponse,
  type SessionHandlers,
} from "./session";
export { resetApiClientForTests } from "./testing";
