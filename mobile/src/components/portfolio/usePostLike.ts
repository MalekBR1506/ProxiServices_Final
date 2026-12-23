import { useRef, useState } from 'react';

import { setLike, toggledLike, withLike, type Post } from '@/lib/portfolio';

// The like of a post. A tap changes the heart and the count at once, then the server answers with the
// truth (one like per user, idempotent). A tap while a request is on its way is ignored. If the request
// fails, the post goes back to what it was and `failed` is true until the next tap.
export function usePostLike(initial: Post) {
  const [post, setPost] = useState(initial);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const toggle = async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    const before = post;
    const target = !before.likedByMe;
    setPost(toggledLike(before));
    try {
      const answer = await setLike(before.id, target);
      setPost((current) => withLike(current, answer));
    } catch {
      setPost(before);
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };

  return { post, toggle, failed };
}
