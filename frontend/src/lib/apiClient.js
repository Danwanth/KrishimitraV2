import axios from "axios";
import { API_BASE_URL } from "./constants";
import { supabase } from "./supabaseClient";

// The ONLY axios instance in the app. Every file in src/api/ imports this.
export const api = axios.create({ baseURL: `${API_BASE_URL}/api`, timeout: 30000 });

// Attach the Supabase access token to every request.
api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Turn any failure into an Error with a readable .message and a .status.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    let message = "Something went wrong. Please try again.";
    if (typeof detail === "string") message = detail;
    else if (Array.isArray(detail) && detail[0]?.msg) message = detail[0].msg.replace(/^Value error, /, "");
    else if (!error.response) message = "Cannot reach the server. Check your internet connection.";
    if (status === 401) await supabase.auth.signOut();          // token expired or invalid: back to login
    const err = new Error(message);
    err.status = status;
    return Promise.reject(err);
  }
);

export const get = (url, params) => api.get(url, { params }).then((r) => r.data);
export const post = (url, body) => api.post(url, body).then((r) => r.data);
export const patch = (url, body) => api.patch(url, body).then((r) => r.data);
export const del = (url) => api.delete(url).then((r) => r.data);
export const postForm = (url, fields) => {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => { if (v !== null && v !== undefined) form.append(k, v); });
  return api.post(url, form, { timeout: 60000 }).then((r) => r.data);
};
