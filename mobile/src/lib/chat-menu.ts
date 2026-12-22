// The long press menu of a message. Pure, tested in __tests__/chat-menu.test.ts.

export type MenuAction = 'reply' | 'copy' | 'delete';

// Nothing can be answered once the chat is read only; copying and deleting for me always work.
export function menuActions(canReply: boolean): MenuAction[] {
  return canReply ? ['reply', 'copy', 'delete'] : ['copy', 'delete'];
}
