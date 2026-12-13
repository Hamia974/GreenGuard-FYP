"use client";

import { apiClient } from "@/lib/api-client";

/** Web push for Health buddy alerts: subscribe this browser or phone, or stop. */

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface PushSettings {
  enabled: boolean;
  public_key: string;
  devices: number;
}

export type PushState = "unsupported" | "blocked" | "off" | "on";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** The VAPID public key arrives base64url-encoded; PushManager wants bytes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  return existing ?? navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function fetchPushSettings(): Promise<PushSettings> {
  const { data } = await apiClient.get<Envelope<PushSettings>>("/notifications/push/key/");
  return data.data;
}

async function saveSubscription(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  await apiClient.post("/notifications/push/subscribe/", { endpoint: json.endpoint, keys: json.keys });
}

/**
 * Whether this browser is currently subscribed. A subscription belongs to the browser,
 * not to an account, so it is saved again for whoever is signed in now: otherwise a
 * browser turned on under one account would look "on" under the next one while its
 * alerts still went to the first.
 */
export async function currentPushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return "off";
  try {
    await saveSubscription(subscription);
  } catch {
    // The state still reads "on"; turning alerts on again will retry the save.
  }
  return "on";
}

/** Asks permission, subscribes this browser and saves it on the server. */
export async function turnOnPush(publicKey: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  await saveSubscription(subscription);
  return "on";
}

/** Unsubscribes this browser and forgets it on the server. */
export async function turnOffPush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const subscription = await reg?.pushManager.getSubscription();
  if (subscription) {
    await apiClient.delete("/notifications/push/subscribe/", { data: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe();
  }
  return "off";
}

export async function sendTestPush(): Promise<{ sent: number; failed: number; devices: number }> {
  const { data } =
    await apiClient.post<Envelope<{ sent: number; failed: number; devices: number }>>("/notifications/push/test/");
  return data.data;
}
