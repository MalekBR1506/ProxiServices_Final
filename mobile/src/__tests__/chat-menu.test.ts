import { menuActions } from '@/lib/chat-menu';

describe('the menu of a message', () => {
  it('offers to answer only while the chat is open', () => {
    expect(menuActions(true)).toEqual(['reply', 'copy', 'delete']);
    expect(menuActions(false)).toEqual(['copy', 'delete']);
  });
});
