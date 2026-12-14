import { ChatRoom, DecryptedMessage, PublicUser } from '../types/cipher';

export const DECOY_GUEST_USER: PublicUser = {
  uid: 'decoy_guest',
  username: 'guest_user',
  usernameLower: 'guest_user',
  displayName: '@guest_user',
  photoURL: '',
  about: 'Encrypted guest workspace',
  readReceiptsEnabled: true,
};

// Decoy PIN opens a clean, empty Sealed/Locked workspace so nothing sensitive is exposed under duress.
export const DECOY_USERS: Record<string, PublicUser> = {};

export const DECOY_CHATS: ChatRoom[] = [];

export const DECOY_PREVIEWS: Record<string, string> = {};

export const DECOY_MESSAGES: Record<string, DecryptedMessage[]> = {};

export function isDecoyChatId(chatId?: string | null): boolean {
  return Boolean(chatId && chatId.startsWith('decoy_chat_'));
}
