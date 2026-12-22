import axiosClient from "axios";
import { getToken } from "@/services/auth-storage";

const rawBase =
  process.env.EXPO_PUBLIC_API_URL ||
  "https://thisnorth-production.up.railway.app";

// Normalize: remove trailing slash and trailing /api so we never double it
const API_BASE_URL = rawBase.replace(/\/+$/, "").replace(/\/api$/, "");

const axios = axiosClient.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: { Accept: "application/json" },
});

axios.interceptors.request.use(async (req) => {
  const token = await getToken();
  if (token) {
    req.headers.Authorization = `Bearer ${token}`;
    console.log("✅ Token attached to request:", req.url);
  } else {
    console.warn("⚠️ No token found for request:", req.url);
  }
  return req;
});

export default axios;