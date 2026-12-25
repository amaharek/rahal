"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playerKey } from "./phone";
import { IS_APP, siteUrl } from "./site";
import type { Room } from "./types";

/** A room, with the moment it was true. Times in it count from there. */
export type LiveRoom = Room & { at: number };
const stamp = (room: Room): LiveRoom => ({ ...room, at: performance.now() });

const NO_ROOM = 4404;

/** Follows a room live, and comes back by itself after a lost connection (R-37). */
export function useRoom(code: string) {
  const [room, setRoom] = useState<LiveRoom | null>(null);
  const [lost, setLost] = useState(false);
  const [missing, setMissing] = useState(false);
  const again = useRef<() => void>(() => {});

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    let over = false;

    const open = async () => {
      clearTimeout(timer);
      // The old connection has nothing more to say, whether or not it knows it is dead.
      if (socket) {
        socket.onclose = null;
        socket.onmessage = null;
        socket.close();
      }
      const base = siteUrl().replace(/^http/, "ws");
      const url = `${base}/api/rooms/${encodeURIComponent(code)}/live`;
      // Pages can't add headers here, so the apps send their key next to the protocol's name.
      const key = IS_APP ? await playerKey() : "";
      if (over) return;
      socket = key ? new WebSocket(url, ["rahal", key]) : new WebSocket(url);
      socket.onmessage = (e) => {
        tries = 0;
        setLost(false);
        setRoom(stamp(JSON.parse(e.data)));
      };
      socket.onclose = (e) => {
        if (over) return;
        if (e.code === NO_ROOM) return setMissing(true);
        setLost(true);
        timer = setTimeout(open, Math.min(4000, 300 * 2 ** tries++));
      };
    };
    // Phones cut connections in the background. Don't wait for the timer when they come back.
    const wake = () => {
      if (document.visibilityState === "visible" && socket?.readyState !== WebSocket.OPEN) open();
    };
    const offline = () => {
      setLost(true);
      socket?.close();
    };
    again.current = open;
    open();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("offline", offline);
    return () => {
      over = true;
      clearTimeout(timer);
      socket?.close();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", offline);
    };
  }, [code]);

  return {
    room,
    lost,
    missing,
    /** Puts in an answer that arrived another way. */
    update: useCallback((next: Room) => setRoom(stamp(next)), []),
    reconnect: useCallback(() => again.current(), []),
  };
}
