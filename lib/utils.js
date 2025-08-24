export function nowISO(){ return new Date().toISOString(); }

export function normalizeMessage({
  platform, // 'twitch' | 'youtube' | 'kick' | ...
  channel,
  authorName,
  authorId,
  message,
  messageId,
  isMod = false,
  isOwner = false,
  isSubscriber = false,
  raw = {}
}){
  return {
    id: messageId || `${platform}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
    platform,
    channel,
    authorName,
    authorId,
    message,
    isMod,
    isOwner,
    isSubscriber,
    ts: Date.now(),
    iso: nowISO(),
    raw
  };
}
