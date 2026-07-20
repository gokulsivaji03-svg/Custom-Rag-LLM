import { isTauri } from "./desktop/runtime";

const BROWSER_API_BASE_URL = "http://127.0.0.1:8000";
const DESKTOP_API_BASE_URL = "http://127.0.0.1:43121";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  (isTauri() ? DESKTOP_API_BASE_URL : BROWSER_API_BASE_URL);
