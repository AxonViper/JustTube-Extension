/*
 * Background script. Gets dislike counts from the Return YouTube Dislike API
 * for the content script.
 *
 * The request is made here because YouTube's page blocks it. Only the video ID
 * is sent, no cookies.
 */
'use strict';

const api = globalThis.browser ?? globalThis.chrome;
const DISLIKE_API = 'https://returnyoutubedislikeapi.com/votes?videoId=';
const VIDEO_ID = /^[\w-]{6,20}$/;

async function fetchDislikes(id) {
  try {
    const r = await fetch(DISLIKE_API + encodeURIComponent(id), { credentials: 'omit' });
    if (!r.ok) return null;
    const data = await r.json();
    if (!data || !Number.isFinite(data.dislikes)) return null;
    return { dislikes: data.dislikes, likes: Number.isFinite(data.likes) ? data.likes : null };
  } catch {
    return null;
  }
}

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'jt:dislikes' || typeof msg.videoId !== 'string' || !VIDEO_ID.test(msg.videoId)) return false;
  fetchDislikes(msg.videoId).then((votes) => sendResponse(votes ?? { dislikes: null, likes: null }));
  return true; // Keeps the message open for the reply.
});
