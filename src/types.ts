import type { Timestamp } from 'firebase/firestore';

export const ADMIN_EMAIL = 'drapple764@gmail.com';

export const CHRISTMAS_ASSETS = {
  treeHero: '/src/assets/images/christmas_tree_hero_1797617467933.jpg',
  santaMascot: '/src/assets/images/santa_gift_mascot_1797617469152.jpg',
  avatarFemale: '/src/assets/images/avatar_servant_female_1797617469195.jpg',
  avatarMale: '/src/assets/images/avatar_servant_male_1797617468265.jpg',
  giftsBanner: '/src/assets/images/christmas_gifts_banner_1797617471058.jpg',
} as const;

export interface GameSettings {
  gameEnabled: boolean;
  drawsPaused: boolean;
  activeRoundId: string;
  gameTitle: string;
  welcomeMessage: string;
  updatedAt?: Timestamp;
}

export interface GameRound {
  id: string;
  roundName: string;
  status: 'active' | 'paused' | 'completed';
  totalServants: number;
  drawsCount: number;
  createdAt?: Timestamp;
  completedAt?: Timestamp | null;
}

export interface Servant {
  id: string;
  name: string;
  photoUrl: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LocalServantSession {
  roundId: string;
  servantId: string;
  servantName: string;
  receiptKey: string;
}

export interface ParticipantRecord {
  id: string;
  roundId: string;
  servantId: string;
  servantName: string;
  deviceHash: string;
  hasDrawn: boolean;
  completedAt?: Timestamp;
}

export interface PoolSlot {
  id: string;
  roundId: string;
  servantId: string;
  servantName: string;
  servantPhotoUrl: string;
  status: 'available' | 'claimed';
  claimedByDrawId?: string;
  hasCompletedDraw: boolean;
  updatedAt?: Timestamp;
}

export interface DrawRecord {
  id: string;
  roundId: string;
  participantId: string;
  participantName: string;
  receiptKey?: string;
  recipientId: string;
  recipientName: string;
  recipientPhotoUrl: string;
  confirmed: boolean;
  createdAt?: Timestamp;
}

export type AppView = 'splash' | 'wheel' | 'reveal' | 'confirmed' | 'admin';
