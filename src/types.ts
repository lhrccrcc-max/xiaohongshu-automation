/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Blogger {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'offline' | 'waiting' | 'completed' | 'recording';
  time?: string;
  progress?: {
    current: number;
    total: number;
  };
  category?: string;
  lastActive?: string;
}

export interface Account {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'offline';
  tasksDone: number;
  tasksTotal: number;
  isCurrent?: boolean;
}

export type ViewType = 'home' | 'tasks' | 'data' | 'account' | 'settings';
